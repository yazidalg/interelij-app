#![no_std]
//! Donor registry: Poseidon commitments, Merkle root, nullifiers and Groth16
//! verification for anonymous objections. Empty skeleton for now (Dec 10).

use soroban_sdk::{contract, contractimpl, Env};

#[contract]
pub struct Registry;

#[contractimpl]
impl Registry {
    /// Contract interface version, bumped when the public API changes.
    pub fn version(_env: Env) -> u32 {
        1
    }
}

mod test;
