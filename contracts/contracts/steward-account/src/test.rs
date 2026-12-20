extern crate std;

use super::*;
use ed25519_dalek::{Signer, SigningKey};
use soroban_sdk::{
    auth::ContractContext,
    contract, contractimpl,
    testutils::{Address as _, BytesN as _},
    vec, IntoVal, Val,
};

/// Registry stand-in: the two reads the account makes, settable per stage.
#[contract]
struct MockRegistry;

#[contracttype]
enum MockKey {
    Window(u32),
    Held(u32),
}

#[contractimpl]
impl MockRegistry {
    pub fn set(env: Env, stage: u32, open: bool, held: bool) {
        env.storage().instance().set(&MockKey::Window(stage), &open);
        env.storage().instance().set(&MockKey::Held(stage), &held);
    }
    pub fn window_open(env: Env, _program: Symbol, stage: u32) -> bool {
        env.storage()
            .instance()
            .get(&MockKey::Window(stage))
            .unwrap_or(false)
    }
    pub fn is_held(env: Env, _program: Symbol, stage: u32) -> bool {
        env.storage()
            .instance()
            .get(&MockKey::Held(stage))
            .unwrap_or(false)
    }
}

struct Setup {
    env: Env,
    account: Address,
    escrow: Address,
    registry: MockRegistryClient<'static>,
    keys: std::vec::Vec<SigningKey>,
    payload: BytesN<32>,
}

fn setup() -> Setup {
    let env = Env::default();
    let keys: std::vec::Vec<SigningKey> = (1u8..=3)
        .map(|i| SigningKey::from_bytes(&[i; 32]))
        .collect();
    let registry_id = env.register(MockRegistry, ());
    let registry = MockRegistryClient::new(&env, &registry_id);
    let mut stewards = Vec::new(&env);
    for k in &keys {
        stewards.push_back(BytesN::from_array(&env, &k.verifying_key().to_bytes()));
    }
    let admin = Address::generate(&env);
    let config = Config {
        stewards,
        threshold: 2,
        admin,
        registry: registry_id,
        program: Symbol::new(&env, "prog1"),
    };
    let account = env.register(StewardAccount, (config,));
    let escrow = Address::generate(&env);
    env.mock_all_auths();
    StewardAccountClient::new(&env, &account).bind_escrow(&escrow);
    env.set_auths(&[]);
    let payload = BytesN::random(&env);
    Setup {
        env,
        account,
        escrow,
        registry,
        keys,
        payload,
    }
}

impl Setup {
    fn sign(&self, which: &[usize]) -> Vec<StewardSig> {
        let mut sigs = Vec::new(&self.env);
        for &i in which {
            let k = &self.keys[i];
            sigs.push_back(StewardSig {
                public_key: BytesN::from_array(&self.env, &k.verifying_key().to_bytes()),
                signature: BytesN::from_array(
                    &self.env,
                    &k.sign(&self.payload.to_array()).to_bytes(),
                ),
            });
        }
        sigs
    }

    fn call(&self, contract: &Address, fn_name: &str, args: Vec<Val>) -> Vec<Context> {
        vec![
            &self.env,
            Context::Contract(ContractContext {
                contract: contract.clone(),
                fn_name: Symbol::new(&self.env, fn_name),
                args,
            }),
        ]
    }

    fn approve(&self, stage: u32) -> Vec<Context> {
        let args = vec![
            &self.env,
            stage.into_val(&self.env),
            self.account.into_val(&self.env),
        ];
        self.call(&self.escrow, APPROVE_FN, args)
    }

    fn check(&self, sigs: Vec<StewardSig>, contexts: Vec<Context>) -> Result<(), Error> {
        self.env
            .try_invoke_contract_check_auth::<Error>(
                &self.account,
                &self.payload,
                sigs.into_val(&self.env),
                &contexts,
            )
            .map_err(|e| e.expect("contract error"))
    }
}

#[test]
fn two_stewards_and_not_held_pass() {
    let s = setup();
    s.registry.set(&0, &true, &false);
    assert_eq!(s.check(s.sign(&[0, 2]), s.approve(0)), Ok(()));
}

#[test]
fn three_stewards_pass() {
    let s = setup();
    s.registry.set(&1, &true, &false);
    assert_eq!(s.check(s.sign(&[0, 1, 2]), s.approve(1)), Ok(()));
}

#[test]
fn one_signature_fails() {
    let s = setup();
    s.registry.set(&0, &true, &false);
    assert_eq!(
        s.check(s.sign(&[1]), s.approve(0)),
        Err(Error::NotEnoughSignatures)
    );
}

#[test]
fn same_steward_twice_fails() {
    let s = setup();
    s.registry.set(&0, &true, &false);
    assert_eq!(
        s.check(s.sign(&[1, 1]), s.approve(0)),
        Err(Error::DuplicateSigner)
    );
}

#[test]
fn unknown_signer_fails() {
    let s = setup();
    s.registry.set(&0, &true, &false);
    let mut sigs = s.sign(&[0]);
    let stranger = SigningKey::from_bytes(&[9; 32]);
    sigs.push_back(StewardSig {
        public_key: BytesN::from_array(&s.env, &stranger.verifying_key().to_bytes()),
        signature: BytesN::from_array(&s.env, &stranger.sign(&s.payload.to_array()).to_bytes()),
    });
    assert_eq!(s.check(sigs, s.approve(0)), Err(Error::UnknownSigner));
}

#[test]
fn signature_over_another_payload_fails() {
    let s = setup();
    s.registry.set(&0, &true, &false);
    let mut sigs = s.sign(&[0]);
    let k = &s.keys[1];
    sigs.push_back(StewardSig {
        public_key: BytesN::from_array(&s.env, &k.verifying_key().to_bytes()),
        signature: BytesN::from_array(&s.env, &k.sign(b"something else").to_bytes()),
    });
    // ed25519_verify traps, so this is a host error rather than a contract error.
    let res = s.env.try_invoke_contract_check_auth::<Error>(
        &s.account,
        &s.payload,
        sigs.into_val(&s.env),
        &s.approve(0),
    );
    assert!(matches!(res, Err(Err(_))));
}

#[test]
fn held_stage_fails() {
    let s = setup();
    s.registry.set(&0, &true, &true);
    assert_eq!(
        s.check(s.sign(&[0, 1]), s.approve(0)),
        Err(Error::StageHeld)
    );
}

#[test]
fn window_never_opened_fails() {
    let s = setup();
    assert_eq!(
        s.check(s.sign(&[0, 1]), s.approve(0)),
        Err(Error::WindowNotOpen)
    );
}

#[test]
fn each_stage_is_checked_on_its_own() {
    let s = setup();
    s.registry.set(&0, &true, &false);
    s.registry.set(&1, &true, &true);
    assert_eq!(s.check(s.sign(&[0, 1]), s.approve(0)), Ok(()));
    assert_eq!(
        s.check(s.sign(&[0, 1]), s.approve(1)),
        Err(Error::StageHeld)
    );
}

#[test]
fn wrong_escrow_fails() {
    let s = setup();
    s.registry.set(&0, &true, &false);
    let other = Address::generate(&s.env);
    let args = vec![&s.env, 0u32.into_val(&s.env), s.account.into_val(&s.env)];
    assert_eq!(
        s.check(s.sign(&[0, 1]), s.call(&other, APPROVE_FN, args)),
        Err(Error::ForbiddenCall)
    );
}

#[test]
fn wrong_function_fails() {
    let s = setup();
    s.registry.set(&0, &true, &false);
    let args = vec![&s.env, 0u32.into_val(&s.env), s.account.into_val(&s.env)];
    assert_eq!(
        s.check(
            s.sign(&[0, 1]),
            s.call(&s.escrow, "dispute_milestone", args)
        ),
        Err(Error::ForbiddenCall)
    );
}

#[test]
fn token_transfer_is_refused() {
    let s = setup();
    let token = Address::generate(&s.env);
    let to = Address::generate(&s.env);
    let args = vec![
        &s.env,
        s.account.into_val(&s.env),
        to.into_val(&s.env),
        5i128.into_val(&s.env),
    ];
    assert_eq!(
        s.check(s.sign(&[0, 1]), s.call(&token, "transfer", args)),
        Err(Error::ForbiddenCall)
    );
}

#[test]
fn a_forbidden_call_next_to_an_approval_is_refused() {
    let s = setup();
    s.registry.set(&0, &true, &false);
    let mut contexts = s.approve(0);
    let args = vec![&s.env, 0u32.into_val(&s.env), s.account.into_val(&s.env)];
    contexts.append(&s.call(&s.escrow, "dispute_milestone", args));
    assert_eq!(
        s.check(s.sign(&[0, 1]), contexts),
        Err(Error::ForbiddenCall)
    );
}

#[test]
fn missing_stage_argument_fails() {
    let s = setup();
    assert_eq!(
        s.check(s.sign(&[0, 1]), s.call(&s.escrow, APPROVE_FN, vec![&s.env])),
        Err(Error::BadArgs)
    );
}

#[test]
fn nothing_is_authorized_before_the_escrow_is_bound() {
    let env = Env::default();
    let k = SigningKey::from_bytes(&[1; 32]);
    let config = Config {
        stewards: vec![
            &env,
            BytesN::from_array(&env, &k.verifying_key().to_bytes()),
        ],
        threshold: 1,
        admin: Address::generate(&env),
        registry: Address::generate(&env),
        program: Symbol::new(&env, "p"),
    };
    let account = env.register(StewardAccount, (config,));
    let payload: BytesN<32> = BytesN::random(&env);
    let sigs = vec![
        &env,
        StewardSig {
            public_key: BytesN::from_array(&env, &k.verifying_key().to_bytes()),
            signature: BytesN::from_array(&env, &k.sign(&payload.to_array()).to_bytes()),
        },
    ];
    let escrow = Address::generate(&env);
    let ctx = vec![
        &env,
        Context::Contract(ContractContext {
            contract: escrow,
            fn_name: Symbol::new(&env, APPROVE_FN),
            args: vec![&env, 0u32.into_val(&env), account.into_val(&env)],
        }),
    ];
    let res =
        env.try_invoke_contract_check_auth::<Error>(&account, &payload, sigs.into_val(&env), &ctx);
    assert_eq!(
        res.map_err(|e| e.expect("contract error")),
        Err(Error::ForbiddenCall)
    );
}

#[test]
fn escrow_binds_once_and_needs_the_admin() {
    let s = setup();
    let client = StewardAccountClient::new(&s.env, &s.account);
    assert!(client.try_bind_escrow(&Address::generate(&s.env)).is_err()); // no auth
    s.env.mock_all_auths();
    assert_eq!(
        client.try_bind_escrow(&Address::generate(&s.env)),
        Err(Ok(Error::EscrowAlreadyBound))
    );
    assert_eq!(client.escrow(), Some(s.escrow.clone()));
}

#[test]
fn bad_config_is_refused() {
    let env = Env::default();
    let pk = BytesN::from_array(&env, &[7; 32]);
    let base = |stewards: Vec<BytesN<32>>, threshold: u32| Config {
        stewards,
        threshold,
        admin: Address::generate(&env),
        registry: Address::generate(&env),
        program: Symbol::new(&env, "p"),
    };
    let one = vec![&env, pk.clone()];
    let dup = vec![&env, pk.clone(), pk];
    for config in [base(one.clone(), 0), base(one, 2), base(dup, 1)] {
        let res = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
            env.register(StewardAccount, (config,))
        }));
        assert!(res.is_err());
    }
}
