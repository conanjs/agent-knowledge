// SRGBToLinear and LinearToSRGB copied from three r187 src/math/ColorManagement.js
function SRGBToLinear( c ) {
  return ( c < 0.04045 ) ? c * 0.0773993808 : Math.pow( c * 0.9478672986 + 0.0521327014, 2.4 );
}
function LinearToSRGB( c ) {
  return ( c < 0.0031308 ) ? c * 12.92 : 1.055 * ( Math.pow( c, 0.41666 ) ) - 0.055;
}
console.log( SRGBToLinear( 0.5 ).toFixed( 9 ) );
console.log( LinearToSRGB( SRGBToLinear( 0.5 ) ).toFixed( 6 ) );
