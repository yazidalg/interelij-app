#![no_std]
//! The stewards' account for one program: the `approver` of its Trustless Work escrow.
//!
//! A Soroban custom account. `__check_auth` accepts an authorization only when
//! - at least `threshold` distinct stewards signed the payload (ed25519, the keys of their Stellar accounts), and
//! - every authorized call is `approve_milestone` on this program's escrow, and
//! - the registry says the stage's objection window was opened (it was requested) and the stage is not held.
//!
//! So a held stage cannot be approved even if every steward signs outside the app: Stellar refuses it.

use soroban_sdk::{
    auth::{Context, CustomAccountInterface},
    contract, contractclient, contracterror, contractimpl, contracttype,
    crypto::Hash,
    Address, BytesN, Env, Symbol, TryFromVal, Vec,
};

/// Trustless Work's milestone approval: `approve_milestone(milestone_index: u32, approver: Address)`.
pub const APPROVE_FN: &str = "approve_milestone";

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    NotEnoughSignatures = 1,
    DuplicateSigner = 2,
    UnknownSigner = 3,
    /// Anything other than approve_milestone on the bound escrow (also: no escrow bound yet).
    ForbiddenCall = 4,
    BadArgs = 5,
    /// A third or more of the program's donors objected to this stage.
    StageHeld = 6,
    /// The stage was never requested (its objection window is not open).
    WindowNotOpen = 7,
    EscrowAlreadyBound = 8,
    BadConfig = 9,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct StewardSig {
    pub public_key: BytesN<32>,
    pub signature: BytesN<64>,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Config {
    /// Ed25519 public keys of the stewards' Stellar accounts.
    pub stewards: Vec<BytesN<32>>,
    pub threshold: u32,
    /// May bind the escrow once (the backend's release signer). Has no say in approvals.
    pub admin: Address,
    pub registry: Address,
    pub program: Symbol,
}

#[contracttype]
enum Key {
    Config,
    Escrow,
}

#[contractclient(name = "RegistryClient")]
pub trait Registry {
    fn window_open(env: Env, program: Symbol, stage: u32) -> bool;
    fn is_held(env: Env, program: Symbol, stage: u32) -> bool;
}

#[contract]
pub struct StewardAccount;

#[contractimpl]
impl StewardAccount {
    pub fn __constructor(env: Env, config: Config) -> Result<(), Error> {
        let n = config.stewards.len();
        if config.threshold == 0 || config.threshold > n {
            return Err(Error::BadConfig);
        }
        for i in 0..n {
            for j in (i + 1)..n {
                if config.stewards.get_unchecked(i) == config.stewards.get_unchecked(j) {
                    return Err(Error::BadConfig);
                }
            }
        }
        env.storage().instance().set(&Key::Config, &config);
        Ok(())
    }

    /// The escrow is deployed after this account (it names the account as its approver), so the admin binds it
    /// once. Until then the account authorizes nothing.
    pub fn bind_escrow(env: Env, escrow: Address) -> Result<(), Error> {
        Self::config(env.clone()).admin.require_auth();
        if env.storage().instance().has(&Key::Escrow) {
            return Err(Error::EscrowAlreadyBound);
        }
        env.storage().instance().set(&Key::Escrow, &escrow);
        Ok(())
    }

    pub fn config(env: Env) -> Config {
        env.storage().instance().get(&Key::Config).unwrap()
    }

    pub fn escrow(env: Env) -> Option<Address> {
        env.storage().instance().get(&Key::Escrow)
    }

    /// Contract interface version, bumped when the public API changes.
    pub fn version(_env: Env) -> u32 {
        1
    }
}

#[contractimpl]
impl CustomAccountInterface for StewardAccount {
    type Signature = Vec<StewardSig>;
    type Error = Error;

    fn __check_auth(
        env: Env,
        signature_payload: Hash<32>,
        signatures: Vec<StewardSig>,
        auth_contexts: Vec<Context>,
    ) -> Result<(), Error> {
        let config = Self::config(env.clone());
        let payload = signature_payload.to_bytes().into();
        let mut signed: Vec<BytesN<32>> = Vec::new(&env);
        for sig in signatures.iter() {
            if !config.stewards.contains(&sig.public_key) {
                return Err(Error::UnknownSigner);
            }
            if signed.contains(&sig.public_key) {
                return Err(Error::DuplicateSigner);
            }
            // Traps on a bad signature.
            env.crypto()
                .ed25519_verify(&sig.public_key, &payload, &sig.signature);
            signed.push_back(sig.public_key);
        }
        if signed.len() < config.threshold {
            return Err(Error::NotEnoughSignatures);
        }

        let escrow = Self::escrow(env.clone()).ok_or(Error::ForbiddenCall)?;
        let approve = Symbol::new(&env, APPROVE_FN);
        let registry = RegistryClient::new(&env, &config.registry);
        for context in auth_contexts.iter() {
            let Context::Contract(call) = context else {
                return Err(Error::ForbiddenCall);
            };
            if call.contract != escrow || call.fn_name != approve {
                return Err(Error::ForbiddenCall);
            }
            // TW milestones are 0-based, like our stages.
            let stage = call
                .args
                .get(0)
                .and_then(|v| u32::try_from_val(&env, &v).ok())
                .ok_or(Error::BadArgs)?;
            if !registry.window_open(&config.program, &stage) {
                return Err(Error::WindowNotOpen);
            }
            if registry.is_held(&config.program, &stage) {
                return Err(Error::StageHeld);
            }
        }
        Ok(())
    }
}

#[cfg(test)]
mod test;
