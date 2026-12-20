extern crate std;

use super::test_fixture as fx;
use super::*;
use soroban_sdk::{symbol_short, testutils::Address as _, BytesN};

fn bytes<const N: usize>(env: &Env, hex: &str) -> BytesN<N> {
    let mut out = [0u8; N];
    for (i, b) in out.iter_mut().enumerate() {
        *b = u8::from_str_radix(&hex[2 * i..2 * i + 2], 16).unwrap();
    }
    BytesN::from_array(env, &out)
}
pub(crate) fn u256(env: &Env, hex: &str) -> U256 {
    U256::from_be_bytes(env, &bytes::<32>(env, hex).into())
}
fn g1(env: &Env, hex: &str) -> Bn254G1Affine {
    Bn254G1Affine::from_bytes(bytes(env, hex))
}
fn g2(env: &Env, hex: &str) -> Bn254G2Affine {
    Bn254G2Affine::from_bytes(bytes(env, hex))
}
fn proof(env: &Env, p: &fx::P) -> Proof {
    Proof {
        a: g1(env, p.a),
        b: g2(env, p.b),
        c: g1(env, p.c),
    }
}
pub(crate) fn vk(env: &Env) -> VerificationKey {
    let mut ic = Vec::new(env);
    for h in fx::VK_IC {
        ic.push_back(g1(env, h));
    }
    VerificationKey {
        alpha: g1(env, fx::VK_ALPHA),
        beta: g2(env, fx::VK_BETA),
        gamma: g2(env, fx::VK_GAMMA),
        delta: g2(env, fx::VK_DELTA),
        ic,
    }
}

pub(crate) const PROG: Symbol = symbol_short!("prog1");

/// Registry with the fixture's 3 deposits registered for PROG and stages 0 and 1 open.
fn setup(env: &Env) -> RegistryClient<'_> {
    env.mock_all_auths();
    env.cost_estimate().budget().reset_unlimited();
    let admin = Address::generate(env);
    let id = env.register(Registry, (admin, vk(env)));
    let c = RegistryClient::new(env, &id);
    for leaf in [fx::LEAF0, fx::LEAF1, fx::LEAF2] {
        c.register_commitment(&PROG, &u256(env, leaf));
    }
    c.set_objection_window(&PROG, &0, &true);
    c.set_objection_window(&PROG, &1, &true);
    c
}

fn object(env: &Env, c: &RegistryClient, p: &fx::P, stage: u32) -> Result<u32, Error> {
    match c.try_submit_objection(
        &PROG,
        &proof(env, p),
        &u256(env, p.root),
        &u256(env, p.nh),
        &stage,
    ) {
        Ok(Ok(n)) => Ok(n),
        Err(Ok(e)) => Err(e),
        other => panic!("unexpected result {other:?}"),
    }
}

#[test]
fn on_chain_root_matches_circomlib_tree() {
    let env = Env::default();
    let c = setup(&env);
    assert_eq!(c.root(&PROG), u256(&env, fx::ROOT));
    assert_eq!(c.donor_count(&PROG), 3);
    assert!(c.is_known_root(&PROG, &u256(&env, fx::ROOT)));
}

#[test]
fn empty_program_has_the_empty_root_and_no_donors() {
    let env = Env::default();
    let c = setup(&env);
    let other = symbol_short!("other");
    assert_eq!(c.donor_count(&other), 0);
    assert_ne!(c.root(&other), c.root(&PROG));
    assert!(!c.is_held(&other, &0));
}

#[test]
fn valid_objection_is_counted() {
    let env = Env::default();
    let c = setup(&env);
    assert_eq!(object(&env, &c, &fx::D1_STAGE0, 0), Ok(1));
    assert_eq!(c.objection_count(&PROG, &0), 1);
    assert!(c.is_nullifier_used(&PROG, &0, &u256(&env, fx::D1_STAGE0.nh)));
}

#[test]
fn same_donor_cannot_object_twice_on_a_stage_even_with_a_fresh_proof() {
    let env = Env::default();
    let c = setup(&env);
    assert_eq!(object(&env, &c, &fx::D1_STAGE0, 0), Ok(1));
    // Groth16 is randomized: a new proof from the same secret has the same nullifier hash.
    assert_ne!(fx::D1_STAGE0.a, fx::D1_STAGE0_AGAIN.a);
    assert_eq!(
        object(&env, &c, &fx::D1_STAGE0_AGAIN, 0),
        Err(Error::NullifierUsed)
    );
    assert_eq!(
        object(&env, &c, &fx::D1_STAGE0, 0),
        Err(Error::NullifierUsed)
    );
    assert_eq!(c.objection_count(&PROG, &0), 1);
}

#[test]
fn same_donor_can_object_on_another_stage() {
    let env = Env::default();
    let c = setup(&env);
    assert_eq!(object(&env, &c, &fx::D1_STAGE0, 0), Ok(1));
    assert_eq!(object(&env, &c, &fx::D1_STAGE1, 1), Ok(1));
}

#[test]
fn two_donors_reach_the_hold_threshold() {
    let env = Env::default();
    let c = setup(&env);
    assert!(!c.is_held(&PROG, &0));
    object(&env, &c, &fx::D1_STAGE0, 0).unwrap();
    // 1 of 3 deposits objected: 1 * 3 >= 3.
    assert!(c.is_held(&PROG, &0));
    assert_eq!(object(&env, &c, &fx::D2_STAGE0, 0), Ok(2));
    assert!(!c.is_held(&PROG, &1));
}

#[test]
fn proof_bound_to_its_stage() {
    let env = Env::default();
    let c = setup(&env);
    // Stage-0 proof submitted as stage 1: the public input differs, so verification fails.
    assert_eq!(
        object(&env, &c, &fx::D1_STAGE0, 1),
        Err(Error::InvalidProof)
    );
}

#[test]
fn tampered_nullifier_hash_is_rejected() {
    let env = Env::default();
    let c = setup(&env);
    let p = &fx::D1_STAGE0;
    let mut nh = u256(&env, p.nh).to_be_bytes();
    nh.set(31, nh.get(31).unwrap() ^ 1);
    let r = c.try_submit_objection(
        &PROG,
        &proof(&env, p),
        &u256(&env, p.root),
        &U256::from_be_bytes(&env, &nh),
        &0,
    );
    assert_eq!(r, Err(Ok(Error::InvalidProof)));
}

#[test]
fn non_canonical_nullifier_hash_is_rejected() {
    // nh + r is the same field element as nh; without the range check it would be a second objection.
    let env = Env::default();
    let c = setup(&env);
    object(&env, &c, &fx::D1_STAGE0, 0).unwrap();
    let r = U256::from_be_bytes(&env, &Bytes::from_array(&env, &FR_MODULUS));
    let alias = u256(&env, fx::D1_STAGE0.nh).add(&r);
    let p = &fx::D1_STAGE0_AGAIN;
    let res = c.try_submit_objection(&PROG, &proof(&env, p), &u256(&env, p.root), &alias, &0);
    assert_eq!(res, Err(Ok(Error::NotInField)));
    assert_eq!(c.objection_count(&PROG, &0), 1);
}

#[test]
fn unknown_root_is_rejected() {
    let env = Env::default();
    let c = setup(&env);
    let p = &fx::D1_STAGE0;
    let res = c.try_submit_objection(
        &symbol_short!("other"),
        &proof(&env, p),
        &u256(&env, p.root),
        &u256(&env, p.nh),
        &0,
    );
    // Other program: window closed first.
    assert_eq!(res, Err(Ok(Error::WindowClosed)));
    c.set_objection_window(&symbol_short!("other"), &0, &true);
    let res = c.try_submit_objection(
        &symbol_short!("other"),
        &proof(&env, p),
        &u256(&env, p.root),
        &u256(&env, p.nh),
        &0,
    );
    assert_eq!(res, Err(Ok(Error::UnknownRoot)));
}

#[test]
fn old_roots_stay_valid_after_more_deposits() {
    let env = Env::default();
    let c = setup(&env);
    c.register_commitment(&PROG, &U256::from_u32(&env, 777));
    assert_ne!(c.root(&PROG), u256(&env, fx::ROOT));
    assert_eq!(object(&env, &c, &fx::D1_STAGE0, 0), Ok(1));
}

#[test]
fn objections_need_an_open_window() {
    let env = Env::default();
    let c = setup(&env);
    c.set_objection_window(&PROG, &0, &false);
    assert_eq!(
        object(&env, &c, &fx::D1_STAGE0, 0),
        Err(Error::WindowClosed)
    );
}

#[test]
fn duplicate_and_out_of_field_commitments_are_rejected() {
    let env = Env::default();
    let c = setup(&env);
    assert_eq!(
        c.try_register_commitment(&PROG, &u256(&env, fx::LEAF0)),
        Err(Ok(Error::DuplicateCommitment))
    );
    let r = U256::from_be_bytes(&env, &Bytes::from_array(&env, &FR_MODULUS));
    assert_eq!(
        c.try_register_commitment(&PROG, &r),
        Err(Ok(Error::NotInField))
    );
    // The same commitment may exist in another program's tree.
    assert_eq!(
        c.register_commitment(&symbol_short!("other"), &u256(&env, fx::LEAF0)),
        0
    );
}

#[test]
fn only_admin_registers_and_opens_windows() {
    let env = Env::default();
    let admin = Address::generate(&env);
    let id = env.register(Registry, (admin, vk(&env)));
    let c = RegistryClient::new(&env, &id);
    assert!(c
        .try_register_commitment(&PROG, &U256::from_u32(&env, 1))
        .is_err());
    assert!(c.try_set_objection_window(&PROG, &0, &true).is_err());
}

#[test]
fn objection_fits_the_transaction_budget() {
    let env = Env::default();
    let c = setup(&env);
    env.cost_estimate().budget().reset_default();
    object(&env, &c, &fx::D1_STAGE0, 0).unwrap();
    let cpu = env.cost_estimate().budget().cpu_instruction_cost();
    std::println!("submit_objection cpu instructions: {cpu}");
    assert!(cpu < 100_000_000, "{cpu}");
}

#[test]
fn registering_fits_the_transaction_budget() {
    let env = Env::default();
    let c = setup(&env);
    env.cost_estimate().budget().reset_default();
    c.register_commitment(&PROG, &U256::from_u32(&env, 9));
    let cpu = env.cost_estimate().budget().cpu_instruction_cost();
    std::println!("register_commitment cpu instructions: {cpu}");
    assert!(cpu < 100_000_000, "{cpu}");
}
