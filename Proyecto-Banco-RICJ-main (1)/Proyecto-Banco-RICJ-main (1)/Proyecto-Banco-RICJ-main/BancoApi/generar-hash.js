// generar-hash.js
// Ejecuta este archivo con: node generar-hash.js

const bcrypt = require('bcrypt');

const password = 'Cliente1';
const saltRounds = 10; // Debe coincidir con el del server.js

console.log('🔐 Generando hash para la contraseña:', password);
console.log('⏳ Procesando...\n');

bcrypt.hash(password, saltRounds, (err, hash) => {
    if (err) {
        console.error('❌ Error al generar el hash:', err);
        return;
    }
    
    console.log('✅ Hash generado exitosamente:');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log(hash);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
    
    console.log('📋 Copia el siguiente SQL y ejecútalo en MySQL:\n');
    console.log(`UPDATE Usuario`);
    console.log(`SET contraseña = '${hash}'`);
    console.log(`WHERE correo = 'joce.trinidad@innovabank.com';\n`);
    
    console.log('✨ Después podrás hacer login con:');
    console.log('   Email: joce.trinidad@innovabank.com');
    console.log('   Password: Cliente1');
});