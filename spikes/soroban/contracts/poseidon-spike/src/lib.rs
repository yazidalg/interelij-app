#![no_std]
//! Spike 1: Poseidon (BN254, circomlib params) via the Soroban host permutation.

use soroban_poseidon::poseidon_hash;
use soroban_sdk::{contract, contractimpl, crypto::bn254::Bn254Fr, Env, Vec, U256};

#[contract]
pub struct PoseidonSpike;

#[contractimpl]
impl PoseidonSpike {
    /// Poseidon(inputs) with circomlib's nInputs = inputs.len() (1 to 4).
    pub fn hash(env: Env, inputs: Vec<U256>) -> U256 {
        match inputs.len() {
            1 => poseidon_hash::<2, Bn254Fr>(&env, &inputs),
            2 => poseidon_hash::<3, Bn254Fr>(&env, &inputs),
            3 => poseidon_hash::<4, Bn254Fr>(&env, &inputs),
            4 => poseidon_hash::<5, Bn254Fr>(&env, &inputs),
            _ => panic!("1 to 4 inputs"),
        }
    }

    /// Diagnostic: the exact input check soroban-poseidon runs.
    pub fn check(env: Env, v: U256) -> bool {
        let modulus = U256::from_be_bytes(
            &env,
            &soroban_sdk::bytesn!(
                &env,
                0x30644e72e131a029b85045b68181585d2833e84879b9709143e1f593f0000001
            )
            .into(),
        );
        v < modulus
    }

    /// Diagnostic: raw host permutation with circomlib t=2 params, no input check.
    pub fn perm1(env: Env, v: U256) -> U256 {
        use soroban_poseidon::{PoseidonConfig, PoseidonSponge};
        type S = PoseidonSponge<2, Bn254Fr>;
        let state = soroban_sdk::vec![&env, U256::from_u32(&env, 0), v];
        let out = env.crypto_hazmat().poseidon_permutation(
            &state,
            soroban_sdk::symbol_short!("BN254"),
            2,
            5,
            <S as PoseidonConfig<2, Bn254Fr>>::ROUNDS_F,
            <S as PoseidonConfig<2, Bn254Fr>>::ROUNDS_P,
            &<S as PoseidonConfig<2, Bn254Fr>>::get_mds(&env),
            &<S as PoseidonConfig<2, Bn254Fr>>::get_rc(&env),
        );
        out.get_unchecked(0)
    }

    /// Diagnostic: host U256 comparison.
    pub fn lt(_env: Env, a: U256, b: U256) -> bool {
        a < b
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::{bytesn, vec};

    #[test]
    fn p_minus_one() {
        let env = Env::default();
        let id = env.register(PoseidonSpike, ());
        let c = PoseidonSpikeClient::new(&env, &id);
        let pm1 = U256::from_be_bytes(
            &env,
            &bytesn!(&env, 0x30644e72e131a029b85045b68181585d2833e84879b9709143e1f593f0000000).into(),
        );
        let h = c.hash(&vec![&env, pm1.clone(), pm1]);
        soroban_sdk::log!(&env, "h", h);
    }

    mod wasm {
        soroban_sdk::contractimport!(file = "../../target/wasm32v1-none/release/poseidon_spike.wasm");
    }

    #[test]
    fn p_minus_one_wasm() {
        let env = Env::default();
        let id = env.register(wasm::WASM, ());
        let c = wasm::Client::new(&env, &id);
        let pm1 = U256::from_be_bytes(
            &env,
            &bytesn!(&env, 0x30644e72e131a029b85045b68181585d2833e84879b9709143e1f593f0000000).into(),
        );
        let h = c.hash(&vec![&env, pm1]);
        extern crate std;
        std::println!("wasm hash(p-1) = {:?}", h);
    }
}
