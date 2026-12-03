// Const generics: a fixed-size API checked by the type system.
#[derive(Debug, Clone, Copy, PartialEq)]
struct Matrix<const R: usize, const C: usize>([[i32; C]; R]);

impl<const R: usize, const C: usize> Matrix<R, C> {
    fn transpose(self) -> Matrix<C, R> {
        let mut out = [[0; R]; C];
        let mut r = 0;
        while r < R { let mut c = 0; while c < C { out[c][r] = self.0[r][c]; c += 1; } r += 1; }
        Matrix(out)
    }
    fn mul<const K: usize>(self, rhs: Matrix<C, K>) -> Matrix<R, K> {
        let mut out = [[0; K]; R];
        for r in 0..R { for k in 0..K { for c in 0..C { out[r][k] += self.0[r][c] * rhs.0[c][k]; } } }
        Matrix(out)
    }
}
struct Buffer<const N: usize = 4>([u8; N]);
const fn first_n<const N: usize>(src: &[u8]) -> [u8; N] {
    let mut out = [0u8; N];
    let mut i = 0;
    while i < N { out[i] = src[i]; i += 1; }
    out
}
const ONE: usize = 1;
fn main() {
    let a = Matrix([[1, 2, 3], [4, 5, 6]]);          // Matrix<2, 3>
    let t = a.transpose();                           // Matrix<3, 2>
    println!("a * t = {:?}", a.mul(t));              // Matrix<2, 2>
    let d: Buffer = Buffer([0; 4]);                  // default N = 4
    println!("default buffer len = {}", d.0.len());
    let head: [u8; 3] = first_n::<_>(b"rustacean");  // N inferred from the annotation
    println!("head = {:?}", head);
    let x = first_n::<{ ONE + 1 }>(b"ab");           // an expression needs braces
    println!("x = {:?}", x);
}
