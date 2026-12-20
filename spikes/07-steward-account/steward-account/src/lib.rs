#![no_std]
// Spike: escrow approver as a custom account. M-of-N steward ed25519 signatures, only
// approve_milestone on one escrow, and the registry's hold is checked inside __check_auth.
use soroban_sdk::{
    auth::{Context, CustomAccountInterface},
    contract, contractclient, contracterror, contractimpl, contracttype, crypto::Hash, Address, BytesN,
    Env, Symbol, TryFromVal, Vec,
};

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    NotEnoughSignatures = 1,
    DuplicateSigner = 2,
    UnknownSigner = 3,
    ForbiddenCall = 4,
    BadArgs = 5,
    StageHeld = 6,
    WindowNotOpen = 7,
    EscrowAlreadyBound = 8,
}

#[contracttype]
#[derive(Clone)]
pub struct StewardSig {
    pub public_key: BytesN<32>,
    pub signature: BytesN<64>,
}

#[contracttype]
enum Key {
    Config,
    Escrow,
}

#[contracttype]
#[derive(Clone)]
pub struct Config {
    pub stewards: Vec<BytesN<32>>,
    pub threshold: u32,
    pub admin: Address,
    pub registry: Address,
    pub program: Symbol,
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
    pub fn __constructor(env: Env, config: Config) {
        env.storage().instance().set(&Key::Config, &config);
    }

    /// The escrow is deployed after this account (it names the account as approver), so it is bound once here.
    pub fn bind_escrow(env: Env, escrow: Address) -> Result<(), Error> {
        let c: Config = env.storage().instance().get(&Key::Config).unwrap();
        c.admin.require_auth();
        if env.storage().instance().has(&Key::Escrow) {
            return Err(Error::EscrowAlreadyBound);
        }
        env.storage().instance().set(&Key::Escrow, &escrow);
        Ok(())
    }
}

#[contractimpl]
impl CustomAccountInterface for StewardAccount {
    type Signature = Vec<StewardSig>;
    type Error = Error;

    fn __check_auth(env: Env, payload: Hash<32>, sigs: Vec<StewardSig>, contexts: Vec<Context>) -> Result<(), Error> {
        let c: Config = env.storage().instance().get(&Key::Config).unwrap();
        let msg = payload.to_bytes().into();
        let mut seen: Vec<BytesN<32>> = Vec::new(&env);
        for s in sigs.iter() {
            if !c.stewards.contains(&s.public_key) {
                return Err(Error::UnknownSigner);
            }
            if seen.contains(&s.public_key) {
                return Err(Error::DuplicateSigner);
            }
            env.crypto().ed25519_verify(&s.public_key, &msg, &s.signature);
            seen.push_back(s.public_key);
        }
        if seen.len() < c.threshold {
            return Err(Error::NotEnoughSignatures);
        }
        let escrow: Address = env.storage().instance().get(&Key::Escrow).ok_or(Error::ForbiddenCall)?;
        let registry = RegistryClient::new(&env, &c.registry);
        for ctx in contexts.iter() {
            let Context::Contract(call) = ctx else { return Err(Error::ForbiddenCall) };
            if call.contract != escrow || call.fn_name != Symbol::new(&env, "approve_milestone") {
                return Err(Error::ForbiddenCall);
            }
            let stage = call.args.get(0).and_then(|v| u32::try_from_val(&env, &v).ok()).ok_or(Error::BadArgs)?;
            if !registry.window_open(&c.program, &stage) {
                return Err(Error::WindowNotOpen);
            }
            if registry.is_held(&c.program, &stage) {
                return Err(Error::StageHeld);
            }
        }
        Ok(())
    }
}
