use std::io::Read;
fn main() {
    let mode = std::env::args().nth(1).unwrap();
    let claimed: usize = 1 << 30; // a length prefix that claims 1 GiB
    match mode.as_str() {
        "with_capacity_2pow62" => { let v: Vec<u8> = Vec::with_capacity(1 << 62); println!("got capacity {}", v.capacity()); }
        "try_reserve_2pow62" => { let mut v: Vec<u8> = Vec::new(); match v.try_reserve(1 << 62) { Ok(()) => println!("reserved"), Err(e) => println!("try_reserve(2^62) -> Err: {e} | {e:?}") } }
        "try_reserve_claimed" => { let mut v: Vec<u8> = Vec::new(); println!("try_reserve(1 GiB) -> {:?}", v.try_reserve(claimed)); }
        "fill_claimed" => {
            // Trust the claim: reserve 1 GiB, then fill it from the (attacker-controlled) stream.
            let mut v: Vec<u8> = Vec::new();
            println!("try_reserve(1 GiB) -> {:?}", v.try_reserve(claimed));
            std::io::repeat(7).take(claimed as u64).read_to_end(&mut v).unwrap();
            println!("filled {} bytes", v.len());
        }
        "fill_capped" => {
            // Pre-allocate at most 1 MiB, and stop reading at a fixed body limit.
            const MAX_BODY: u64 = 64 << 20;
            let mut v: Vec<u8> = Vec::with_capacity(claimed.min(1 << 20));
            std::io::repeat(7).take(claimed as u64).take(MAX_BODY + 1).read_to_end(&mut v).unwrap();
            println!("read {} bytes, then rejected: over the {} byte limit = {}", v.len(), MAX_BODY, v.len() as u64 > MAX_BODY);
        }
        _ => unreachable!(),
    }
}