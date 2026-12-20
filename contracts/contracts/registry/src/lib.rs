#![no_std]
//! Donor registry for anonymous objections.
//!
//! Per program: an incremental Poseidon Merkle tree of deposit commitments (10 levels, Soroban host
//! Poseidon with circomlib params), every root it has had, and per stage the nullifier hashes already
//! used plus an objection count. `submit_objection` verifies a Groth16 proof (BN254, circuit
//! `circuits/src/objection.circom`) that the caller knows a leaf of a known root, without saying which.
//!
//! Two ways in:
//! - `donate` (version 3, for version 2 programs): the donor's own call moves USDC into the program's escrow and
//!   appends the donor's commitment in the same transaction, so no one else can attach a commitment to it. The
//!   escrow, token and minimum come from storage, set once by the admin with `set_program_escrow`.
//! - `register_commitment` (legacy programs): the admin (the backend) registers a commitment after it verifies a
//!   separate USDC deposit on chain.

use soroban_poseidon::poseidon_hash;
use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype,
    crypto::bn254::{Bn254Fr, Bn254G1Affine, Bn254G2Affine},
    token, vec, Address, Bytes, Env, Symbol, Vec, U256,
};

/// The Trustless Work multi-release escrow, imported from the deployed wasm so `get_escrow` decodes exactly.
/// Source: `stellar contract fetch --network testnet --id CABUIJOBYP5VSEONSQEOY7VMRDZIGS2QOL4LIBNVSO5WVBEQBDUS5P2D`
/// (branch multi-release-main of github.com/Trustless-Work/trustlesswork-smart-contract-stellar).
pub mod tw_escrow {
    soroban_sdk::contractimport!(file = "tw_escrow.wasm");
}

pub const LEVELS: u32 = 10;
/// Every root the tree has had stays valid for objections, so late proofs against an older root still work.
const TTL_BUMP: u32 = 535_000; // ~31 days of ledgers
const TTL_THRESHOLD: u32 = 100_000;
/// Smallest donation when `set_program_escrow` gets no positive minimum: 1 USDC (7 decimals).
pub const DEFAULT_MIN_AMOUNT: i128 = 10_000_000;

/// BN254 scalar field modulus r. Public inputs at or above r are rejected: `Bn254Fr` would silently
/// reduce them, which would let `nh` and `nh + r` pass as two different nullifiers for one proof.
const FR_MODULUS: [u8; 32] = [
    0x30, 0x64, 0x4e, 0x72, 0xe1, 0x31, 0xa0, 0x29, 0xb8, 0x50, 0x45, 0xb6, 0x81, 0x81, 0x58, 0x5d,
    0x28, 0x33, 0xe8, 0x48, 0x79, 0xb9, 0x70, 0x91, 0x43, 0xe1, 0xf5, 0x93, 0xf0, 0x00, 0x00, 0x01,
];

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    /// A public input or commitment is not a canonical BN254 field element.
    NotInField = 1,
    DuplicateCommitment = 2,
    TreeFull = 3,
    /// The proof's root was never a root of this program's tree.
    UnknownRoot = 4,
    /// This deposit already objected to this stage.
    NullifierUsed = 5,
    InvalidProof = 6,
    /// Objections for this stage are not open.
    WindowClosed = 7,
    MalformedVerifyingKey = 8,
    /// `set_program_escrow` was already called for this program.
    EscrowAlreadySet = 9,
    /// No escrow is set for this program, so it cannot take donations through `donate`.
    UnknownProgram = 10,
    /// The donation is below the program's minimum.
    BelowMinimum = 11,
    /// The escrow's approver is no longer the one set for the program (its roles were changed while it was empty).
    ApproverChanged = 12,
    /// The escrow does not hold the token set for the program.
    TokenMismatch = 13,
}

#[derive(Clone)]
#[contracttype]
pub struct VerificationKey {
    pub alpha: Bn254G1Affine,
    pub beta: Bn254G2Affine,
    pub gamma: Bn254G2Affine,
    pub delta: Bn254G2Affine,
    pub ic: Vec<Bn254G1Affine>,
}

#[derive(Clone)]
#[contracttype]
pub struct Proof {
    pub a: Bn254G1Affine,
    pub b: Bn254G2Affine,
    pub c: Bn254G1Affine,
}

/// Where a program's donations go, set once by the admin.
#[derive(Clone, Debug, Eq, PartialEq)]
#[contracttype]
pub struct ProgramEscrow {
    pub escrow: Address,
    pub token: Address,
    /// The escrow's `approver` role (the program's steward account); `donate` refuses if the escrow says otherwise.
    pub approver: Address,
    pub min_amount: i128,
}

#[derive(Clone)]
#[contracttype]
struct Tree {
    next_index: u32,
    root: U256,
    /// Left-most filled node per level, the standard incremental-tree frontier.
    filled: Vec<U256>,
}

#[contracttype]
enum Key {
    Admin,
    Vk,
    Zeros,
    Tree(Symbol),
    Root(Symbol, U256),
    Commitment(Symbol, U256),
    Nullifier(Symbol, u32, U256),
    Objections(Symbol, u32),
    Window(Symbol, u32),
    Escrow(Symbol),
}

#[contractevent]
pub struct CommitmentRegistered {
    #[topic]
    pub program: Symbol,
    pub commitment: U256,
    pub leaf_index: u32,
    pub root: U256,
}

/// One donation through `donate`: the USDC transfer and the commitment's leaf, in one transaction.
#[contractevent]
pub struct Donated {
    #[topic]
    pub program: Symbol,
    pub commitment: U256,
    pub leaf_index: u32,
    pub root: U256,
    pub amount: i128,
}

#[contractevent]
pub struct ObjectionWindow {
    #[topic]
    pub program: Symbol,
    #[topic]
    pub stage: u32,
    pub open: bool,
}

#[contractevent]
pub struct ObjectionVerified {
    #[topic]
    pub program: Symbol,
    #[topic]
    pub stage: u32,
    pub nullifier_hash: U256,
    pub count: u32,
}

fn hash2(env: &Env, a: &U256, b: &U256) -> U256 {
    poseidon_hash::<3, Bn254Fr>(env, &vec![env, a.clone(), b.clone()])
}

fn in_field(env: &Env, v: &U256) -> bool {
    *v < U256::from_be_bytes(env, &Bytes::from_array(env, &FR_MODULUS))
}

fn bump<K: soroban_sdk::IntoVal<Env, soroban_sdk::Val>>(env: &Env, key: &K) {
    env.storage()
        .persistent()
        .extend_ttl(key, TTL_THRESHOLD, TTL_BUMP);
}

#[contract]
pub struct Registry;

#[contractimpl]
impl Registry {
    pub fn __constructor(env: Env, admin: Address, vk: VerificationKey) -> Result<(), Error> {
        if vk.ic.len() != 4 {
            return Err(Error::MalformedVerifyingKey); // 3 public inputs + 1
        }
        let mut zeros = vec![&env, U256::from_u32(&env, 0)];
        for i in 0..LEVELS {
            let z = zeros.get_unchecked(i);
            zeros.push_back(hash2(&env, &z, &z));
        }
        let s = env.storage().instance();
        s.set(&Key::Admin, &admin);
        s.set(&Key::Vk, &vk);
        s.set(&Key::Zeros, &zeros);
        Ok(())
    }

    /// Contract interface version, bumped when the public API changes.
    pub fn version(_env: Env) -> u32 {
        3
    }

    /// Appends a deposit commitment to the program's tree. Admin only, for legacy programs whose deposits are
    /// separate transfers. Returns the leaf index.
    pub fn register_commitment(env: Env, program: Symbol, commitment: U256) -> Result<u32, Error> {
        Self::admin(&env).require_auth();
        let (leaf_index, root) = Self::insert(&env, &program, &commitment)?;
        CommitmentRegistered {
            program,
            commitment,
            leaf_index,
            root,
        }
        .publish(&env);
        Ok(leaf_index)
    }

    /// Sets where the program's donations go. Admin only, once per program, when the program is created.
    /// `min_amount` at or below 0 means `DEFAULT_MIN_AMOUNT`.
    pub fn set_program_escrow(
        env: Env,
        program: Symbol,
        escrow: Address,
        token: Address,
        approver: Address,
        min_amount: i128,
    ) -> Result<(), Error> {
        Self::admin(&env).require_auth();
        let key = Key::Escrow(program);
        let p = env.storage().persistent();
        if p.has(&key) {
            return Err(Error::EscrowAlreadySet);
        }
        let min_amount = if min_amount > 0 {
            min_amount
        } else {
            DEFAULT_MIN_AMOUNT
        };
        p.set(
            &key,
            &ProgramEscrow {
                escrow,
                token,
                approver,
                min_amount,
            },
        );
        bump(&env, &key);
        Ok(())
    }

    pub fn program_escrow(env: Env, program: Symbol) -> Option<ProgramEscrow> {
        env.storage().persistent().get(&Key::Escrow(program))
    }

    /// A donation: moves `amount` of the program's token from `from` into the program's escrow and appends
    /// `commitment` to the program's tree, atomically. `from` authorizes this call and the nested transfer.
    /// Returns the leaf index.
    pub fn donate(
        env: Env,
        program: Symbol,
        from: Address,
        amount: i128,
        commitment: U256,
    ) -> Result<u32, Error> {
        from.require_auth();
        let cfg: ProgramEscrow = env
            .storage()
            .persistent()
            .get(&Key::Escrow(program.clone()))
            .ok_or(Error::UnknownProgram)?;
        if amount < cfg.min_amount {
            return Err(Error::BelowMinimum);
        }
        // Trustless Work lets the platform change an empty escrow's roles; refuse to fund one whose approver moved.
        let escrow = tw_escrow::Client::new(&env, &cfg.escrow).get_escrow();
        if escrow.roles.approver != cfg.approver {
            return Err(Error::ApproverChanged);
        }
        if escrow.trustline.address != cfg.token {
            return Err(Error::TokenMismatch);
        }
        token::Client::new(&env, &cfg.token).transfer(&from, &cfg.escrow, &amount);
        let (leaf_index, root) = Self::insert(&env, &program, &commitment)?;
        bump(&env, &Key::Escrow(program.clone()));
        Donated {
            program,
            commitment,
            leaf_index,
            root,
            amount,
        }
        .publish(&env);
        Ok(leaf_index)
    }

    /// Opens or closes objections for a stage. Admin only (the backend, when a steward requests the stage).
    pub fn set_objection_window(env: Env, program: Symbol, stage: u32, open: bool) {
        Self::admin(&env).require_auth();
        let key = Key::Window(program.clone(), stage);
        env.storage().persistent().set(&key, &open);
        bump(&env, &key);
        ObjectionWindow {
            program,
            stage,
            open,
        }
        .publish(&env);
    }

    /// Records an anonymous objection. Anyone may submit; the proof is the authorization.
    /// Public inputs are [root, nullifier_hash, stage] in the circuit's order. Returns the new count.
    pub fn submit_objection(
        env: Env,
        program: Symbol,
        proof: Proof,
        root: U256,
        nullifier_hash: U256,
        stage: u32,
    ) -> Result<u32, Error> {
        if !Self::window_open(env.clone(), program.clone(), stage) {
            return Err(Error::WindowClosed);
        }
        if !in_field(&env, &root) || !in_field(&env, &nullifier_hash) {
            return Err(Error::NotInField);
        }
        let p = env.storage().persistent();
        if !p.has(&Key::Root(program.clone(), root.clone())) {
            return Err(Error::UnknownRoot);
        }
        let nkey = Key::Nullifier(program.clone(), stage, nullifier_hash.clone());
        if p.has(&nkey) {
            return Err(Error::NullifierUsed);
        }
        let inputs = vec![
            &env,
            Bn254Fr::from_u256(root),
            Bn254Fr::from_u256(nullifier_hash.clone()),
            Bn254Fr::from_u256(U256::from_u32(&env, stage)),
        ];
        if !Self::verify(&env, &proof, &inputs) {
            return Err(Error::InvalidProof);
        }
        let okey = Key::Objections(program.clone(), stage);
        let count = p.get::<_, u32>(&okey).unwrap_or(0) + 1;
        p.set(&nkey, &true);
        p.set(&okey, &count);
        bump(&env, &nkey);
        bump(&env, &okey);
        ObjectionVerified {
            program,
            stage,
            nullifier_hash,
            count,
        }
        .publish(&env);
        Ok(count)
    }

    pub fn objection_count(env: Env, program: Symbol, stage: u32) -> u32 {
        env.storage()
            .persistent()
            .get(&Key::Objections(program, stage))
            .unwrap_or(0)
    }

    /// Number of registered deposits (leaves) for the program.
    pub fn donor_count(env: Env, program: Symbol) -> u32 {
        let zeros: Vec<U256> = env.storage().instance().get(&Key::Zeros).unwrap();
        Self::tree(&env, &program, &zeros).next_index
    }

    pub fn root(env: Env, program: Symbol) -> U256 {
        let zeros: Vec<U256> = env.storage().instance().get(&Key::Zeros).unwrap();
        Self::tree(&env, &program, &zeros).root
    }

    pub fn is_known_root(env: Env, program: Symbol, root: U256) -> bool {
        env.storage().persistent().has(&Key::Root(program, root))
    }

    pub fn is_nullifier_used(env: Env, program: Symbol, stage: u32, nullifier_hash: U256) -> bool {
        env.storage()
            .persistent()
            .has(&Key::Nullifier(program, stage, nullifier_hash))
    }

    pub fn window_open(env: Env, program: Symbol, stage: u32) -> bool {
        env.storage()
            .persistent()
            .get(&Key::Window(program, stage))
            .unwrap_or(false)
    }

    /// True when objections reach a third of registered deposits: the stage should not be approved.
    pub fn is_held(env: Env, program: Symbol, stage: u32) -> bool {
        let donors = Self::donor_count(env.clone(), program.clone());
        let objections = Self::objection_count(env, program, stage);
        donors > 0 && objections * 3 >= donors
    }

    fn admin(env: &Env) -> Address {
        env.storage().instance().get(&Key::Admin).unwrap()
    }

    /// Appends a commitment to the program's tree and records the new root. Returns (leaf index, root).
    fn insert(env: &Env, program: &Symbol, commitment: &U256) -> Result<(u32, U256), Error> {
        if !in_field(env, commitment) {
            return Err(Error::NotInField);
        }
        let ckey = Key::Commitment(program.clone(), commitment.clone());
        if env.storage().persistent().has(&ckey) {
            return Err(Error::DuplicateCommitment);
        }
        let zeros: Vec<U256> = env.storage().instance().get(&Key::Zeros).unwrap();
        let tkey = Key::Tree(program.clone());
        let mut tree = Self::tree(env, program, &zeros);
        let leaf_index = tree.next_index;
        if leaf_index >= 1 << LEVELS {
            return Err(Error::TreeFull);
        }

        let mut idx = leaf_index;
        let mut node = commitment.clone();
        for level in 0..LEVELS {
            if idx & 1 == 0 {
                tree.filled.set(level, node.clone());
                node = hash2(env, &node, &zeros.get_unchecked(level));
            } else {
                node = hash2(env, &tree.filled.get_unchecked(level), &node);
            }
            idx >>= 1;
        }
        tree.next_index += 1;
        tree.root = node.clone();

        let p = env.storage().persistent();
        p.set(&tkey, &tree);
        p.set(&ckey, &true);
        let rkey = Key::Root(program.clone(), node.clone());
        p.set(&rkey, &true);
        for k in [&tkey, &ckey, &rkey] {
            bump(env, k);
        }
        env.storage().instance().extend_ttl(TTL_THRESHOLD, TTL_BUMP);
        Ok((leaf_index, node))
    }

    fn tree(env: &Env, program: &Symbol, zeros: &Vec<U256>) -> Tree {
        env.storage()
            .persistent()
            .get(&Key::Tree(program.clone()))
            .unwrap_or_else(|| Tree {
                next_index: 0,
                root: zeros.get_unchecked(LEVELS),
                filled: zeros.slice(0..LEVELS),
            })
    }

    /// Groth16 verification, as in soroban-examples' bn254 verifier (spike 02).
    fn verify(env: &Env, proof: &Proof, inputs: &Vec<Bn254Fr>) -> bool {
        let vk: VerificationKey = env.storage().instance().get(&Key::Vk).unwrap();
        let bn = env.crypto().bn254();
        let mut vk_x = vk.ic.get_unchecked(0);
        for (signal, point) in inputs.iter().zip(vk.ic.iter().skip(1)) {
            vk_x = bn.g1_add(&vk_x, &bn.g1_mul(&point, &signal));
        }
        let neg_a = -proof.a.clone();
        bn.pairing_check(
            vec![env, neg_a, vk.alpha, vk_x, proof.c.clone()],
            vec![env, proof.b.clone(), vk.beta, vk.gamma, vk.delta],
        )
    }
}

#[cfg(test)]
mod test;
#[cfg(test)]
mod test_donate;
#[cfg(test)]
mod test_fixture;
