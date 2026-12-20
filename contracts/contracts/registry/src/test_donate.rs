//! `donate` (version 3): the USDC transfer and the commitment in one call, against a real Trustless Work escrow
//! (the deployed multi-release wasm, imported in `tw_escrow`) and a Stellar Asset Contract test token.

extern crate std;

use super::test::{u256, vk, PROG};
use super::test_fixture as fx;
use super::*;
use soroban_sdk::{
    symbol_short,
    testutils::{Address as _, AuthorizedFunction, AuthorizedInvocation},
    token::{StellarAssetClient, TokenClient},
    IntoVal, String as SStr,
};

const USDC: i128 = 10_000_000;

struct World<'a> {
    env: Env,
    reg: RegistryClient<'a>,
    usdc: TokenClient<'a>,
    escrow: Address,
    approver: Address,
    donor: Address,
}

fn new_tw_escrow(env: &Env, token: &Address, approver: &Address) -> Address {
    let id = env.register(tw_escrow::WASM, ());
    let platform = Address::generate(env);
    let s = |v: &str| SStr::from_str(env, v);
    let milestone = tw_escrow::Milestone {
        amount: 50 * USDC,
        description: s("stage 1"),
        evidence: s(""),
        flags: tw_escrow::Flags {
            approved: false,
            disputed: false,
            released: false,
            resolved: false,
        },
        receiver: Address::generate(env),
        status: s("pending"),
    };
    tw_escrow::Client::new(env, &id).initialize_escrow(&tw_escrow::Escrow {
        description: s("test"),
        engagement_id: s("prog1"),
        milestones: vec![env, milestone],
        platform_fee: 0,
        receiver_memo: 0,
        roles: tw_escrow::Roles {
            approver: approver.clone(),
            dispute_resolver: platform.clone(),
            platform: platform.clone(),
            release_signer: platform.clone(),
            service_provider: platform,
        },
        title: s("test"),
        trustline: tw_escrow::Trustline {
            address: token.clone(),
        },
    });
    id
}

/// A registry, a test USDC, a Trustless Work escrow set for PROG and a donor holding 100 USDC.
fn world<'a>() -> World<'a> {
    let env = Env::default();
    env.mock_all_auths();
    env.cost_estimate().budget().reset_unlimited();
    let admin = Address::generate(&env);
    let reg = RegistryClient::new(&env, &env.register(Registry, (admin, vk(&env))));
    let sac = env.register_stellar_asset_contract_v2(Address::generate(&env));
    let usdc = TokenClient::new(&env, &sac.address());
    let approver = Address::generate(&env);
    let escrow = new_tw_escrow(&env, &sac.address(), &approver);
    reg.set_program_escrow(&PROG, &escrow, &sac.address(), &approver, &0);
    let donor = Address::generate(&env);
    StellarAssetClient::new(&env, &sac.address()).mint(&donor, &(100 * USDC));
    World {
        env,
        reg,
        usdc,
        escrow,
        approver,
        donor,
    }
}

fn n(w: &World, v: u32) -> U256 {
    U256::from_u32(&w.env, v)
}

#[test]
fn transfer_and_commitment_happen_together() {
    let w = world();
    assert_eq!(w.reg.donate(&PROG, &w.donor, &(5 * USDC), &n(&w, 42)), 0);
    assert_eq!(w.usdc.balance(&w.escrow), 5 * USDC);
    assert_eq!(w.usdc.balance(&w.donor), 95 * USDC);
    assert_eq!(w.reg.donor_count(&PROG), 1);
    assert!(w.reg.is_known_root(&PROG, &w.reg.root(&PROG)));
    assert_eq!(w.reg.donate(&PROG, &w.donor, &USDC, &n(&w, 43)), 1);
    assert_eq!(w.usdc.balance(&w.escrow), 6 * USDC);
}

#[test]
fn donate_builds_the_same_tree_as_register_commitment() {
    let w = world();
    for leaf in [fx::LEAF0, fx::LEAF1, fx::LEAF2] {
        w.reg.donate(&PROG, &w.donor, &USDC, &u256(&w.env, leaf));
    }
    assert_eq!(w.reg.root(&PROG), u256(&w.env, fx::ROOT));
}

#[test]
fn from_authorizes_donate_and_the_nested_transfer() {
    let w = world();
    let c = n(&w, 7);
    w.reg.donate(&PROG, &w.donor, &(2 * USDC), &c);
    assert_eq!(
        w.env.auths(),
        std::vec![(
            w.donor.clone(),
            AuthorizedInvocation {
                function: AuthorizedFunction::Contract((
                    w.reg.address.clone(),
                    Symbol::new(&w.env, "donate"),
                    (PROG, w.donor.clone(), 2 * USDC, c).into_val(&w.env),
                )),
                sub_invocations: std::vec![AuthorizedInvocation {
                    function: AuthorizedFunction::Contract((
                        w.usdc.address.clone(),
                        Symbol::new(&w.env, "transfer"),
                        (w.donor.clone(), w.escrow.clone(), 2 * USDC).into_val(&w.env),
                    )),
                    sub_invocations: std::vec![],
                }],
            }
        )]
    );
}

#[test]
fn donate_without_the_donors_auth_fails() {
    let w = world();
    w.env.set_auths(&[]);
    assert!(w.reg.try_donate(&PROG, &w.donor, &USDC, &n(&w, 1)).is_err());
    assert_eq!(w.usdc.balance(&w.escrow), 0);
    assert_eq!(w.reg.donor_count(&PROG), 0);
}

#[test]
fn unknown_program_is_refused() {
    let w = world();
    let r = w
        .reg
        .try_donate(&symbol_short!("other"), &w.donor, &USDC, &n(&w, 1));
    assert_eq!(r, Err(Ok(Error::UnknownProgram)));
    assert_eq!(w.usdc.balance(&w.donor), 100 * USDC);
}

#[test]
fn below_minimum_is_refused() {
    let w = world();
    assert_eq!(w.reg.program_escrow(&PROG).unwrap().min_amount, USDC);
    for amount in [USDC - 1, 0, -USDC] {
        let r = w.reg.try_donate(&PROG, &w.donor, &amount, &n(&w, 1));
        assert_eq!(r, Err(Ok(Error::BelowMinimum)));
    }
    assert_eq!(w.usdc.balance(&w.donor), 100 * USDC);
}

#[test]
fn duplicate_commitment_rolls_back_the_transfer() {
    let w = world();
    w.reg.donate(&PROG, &w.donor, &USDC, &n(&w, 9));
    let r = w.reg.try_donate(&PROG, &w.donor, &(3 * USDC), &n(&w, 9));
    assert_eq!(r, Err(Ok(Error::DuplicateCommitment)));
    assert_eq!(w.usdc.balance(&w.donor), 99 * USDC);
    assert_eq!(w.usdc.balance(&w.escrow), USDC);
    assert_eq!(w.reg.donor_count(&PROG), 1);
}

#[test]
fn out_of_field_commitment_rolls_back_the_transfer() {
    let w = world();
    let r = U256::from_be_bytes(&w.env, &Bytes::from_array(&w.env, &FR_MODULUS));
    assert_eq!(
        w.reg.try_donate(&PROG, &w.donor, &USDC, &r),
        Err(Ok(Error::NotInField))
    );
    assert_eq!(w.usdc.balance(&w.donor), 100 * USDC);
}

#[test]
fn approver_not_matching_the_escrow_is_refused_with_no_transfer() {
    let w = world();
    let other = symbol_short!("prog2");
    let stranger = Address::generate(&w.env);
    w.reg
        .set_program_escrow(&other, &w.escrow, &w.usdc.address, &stranger, &0);
    let r = w.reg.try_donate(&other, &w.donor, &USDC, &n(&w, 1));
    assert_eq!(r, Err(Ok(Error::ApproverChanged)));
    assert_eq!(w.usdc.balance(&w.donor), 100 * USDC);
    assert_eq!(w.usdc.balance(&w.escrow), 0);
}

#[test]
fn approver_swapped_on_the_empty_escrow_is_refused() {
    let w = world();
    // Trustless Work lets the platform change roles while the escrow holds nothing.
    let tw = tw_escrow::Client::new(&w.env, &w.escrow);
    let mut e = tw.get_escrow();
    assert_eq!(e.roles.approver, w.approver);
    let platform = e.roles.platform.clone();
    e.roles.approver = Address::generate(&w.env);
    tw.update_escrow(&platform, &e);
    let r = w.reg.try_donate(&PROG, &w.donor, &USDC, &n(&w, 1));
    assert_eq!(r, Err(Ok(Error::ApproverChanged)));
    assert_eq!(w.usdc.balance(&w.escrow), 0);
    assert_eq!(w.usdc.balance(&w.donor), 100 * USDC);
}

#[test]
fn escrow_holding_another_token_is_refused() {
    let w = world();
    let other_token = w
        .env
        .register_stellar_asset_contract_v2(Address::generate(&w.env));
    let other = symbol_short!("prog2");
    w.reg
        .set_program_escrow(&other, &w.escrow, &other_token.address(), &w.approver, &0);
    let r = w.reg.try_donate(&other, &w.donor, &USDC, &n(&w, 1));
    assert_eq!(r, Err(Ok(Error::TokenMismatch)));
}

#[test]
fn escrow_is_set_once_by_the_admin_only() {
    let w = world();
    assert_eq!(
        w.reg
            .try_set_program_escrow(&PROG, &w.escrow, &w.usdc.address, &w.approver, &(5 * USDC)),
        Err(Ok(Error::EscrowAlreadySet))
    );
    assert_eq!(
        w.reg.program_escrow(&PROG),
        Some(ProgramEscrow {
            escrow: w.escrow.clone(),
            token: w.usdc.address.clone(),
            approver: w.approver.clone(),
            min_amount: USDC,
        })
    );
    w.env.set_auths(&[]);
    let r = w.reg.try_set_program_escrow(
        &symbol_short!("prog3"),
        &w.escrow,
        &w.usdc.address,
        &w.approver,
        &0,
    );
    assert!(r.is_err());
}

#[test]
fn custom_minimum_applies() {
    let w = world();
    let p = symbol_short!("prog4");
    w.reg
        .set_program_escrow(&p, &w.escrow, &w.usdc.address, &w.approver, &(5 * USDC));
    assert_eq!(
        w.reg.try_donate(&p, &w.donor, &(4 * USDC), &n(&w, 1)),
        Err(Ok(Error::BelowMinimum))
    );
    assert_eq!(w.reg.donate(&p, &w.donor, &(5 * USDC), &n(&w, 1)), 0);
}

#[test]
fn legacy_register_commitment_still_works_next_to_donate() {
    let w = world();
    w.reg.donate(&PROG, &w.donor, &USDC, &n(&w, 1));
    assert_eq!(w.reg.register_commitment(&PROG, &n(&w, 2)), 1);
    assert_eq!(
        w.reg.try_donate(&PROG, &w.donor, &USDC, &n(&w, 2)),
        Err(Ok(Error::DuplicateCommitment))
    );
    assert_eq!(w.reg.version(), 3);
}

#[test]
fn donating_fits_the_transaction_budget() {
    let w = world();
    w.env.cost_estimate().budget().reset_default();
    w.reg.donate(&PROG, &w.donor, &USDC, &n(&w, 5));
    let cpu = w.env.cost_estimate().budget().cpu_instruction_cost();
    std::println!("donate cpu instructions: {cpu}");
    assert!(cpu < 100_000_000, "{cpu}");
}
