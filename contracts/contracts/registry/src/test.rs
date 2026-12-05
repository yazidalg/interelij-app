#![cfg(test)]

use super::*;
use soroban_sdk::Env;

#[test]
fn reports_version() {
    let env = Env::default();
    let contract_id = env.register(Registry, ());
    let client = RegistryClient::new(&env, &contract_id);

    assert_eq!(client.version(), 1);
}
