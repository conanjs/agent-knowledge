const header = Buffer.from( 'glTF', 'ascii' );
console.log( '0x' + header.readUInt32LE( 0 ).toString( 16 ).toUpperCase() );
