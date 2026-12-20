#![no_std]
// Spike only: the two registry reads the steward account makes, settable by anyone.
use soroban_sdk::{contract, contractimpl, contracttype, Env, Symbol};

#[contracttype]
enum Key {
    Window(Symbol, u32),
    Held(Symbol, u32),
}

#[contract]
pub struct MockRegistry;

#[contractimpl]
impl MockRegistry {
    pub fn set(env: Env, program: Symbol, stage: u32, open: bool, held: bool) {
        env.storage().persistent().set(&Key::Window(program.clone(), stage), &open);
        env.storage().persistent().set(&Key::Held(program, stage), &held);
    }
    pub fn window_open(env: Env, program: Symbol, stage: u32) -> bool {
        env.storage().persistent().get(&Key::Window(program, stage)).unwrap_or(false)
    }
    pub fn is_held(env: Env, program: Symbol, stage: u32) -> bool {
        env.storage().persistent().get(&Key::Held(program, stage)).unwrap_or(false)
    }
}
