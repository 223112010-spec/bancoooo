// generar-hash-eje-ge.js
const bcrypt = require('bcrypt');
const saltRounds = 10;

(async () => {
  const pwdGerente = 'Gerente1';
  const pwdEjecutivo = 'Ejecutivo1';

  const [hGerente, hEjec] = await Promise.all([
    bcrypt.hash(pwdGerente, saltRounds),
    bcrypt.hash(pwdEjecutivo, saltRounds),
  ]);

  console.log('HASH_GERENTE =', hGerente);
  console.log('HASH_EJECUTIVO =', hEjec);
})();