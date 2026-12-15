import { loadConfig, loadEnvFile } from './config/env';
import { createDefaultApp } from './create-default-app';

loadEnvFile();
const config = loadConfig();

if (config.isProduction && !config.accessPassword && !config.openAccess) {
  // Sem login de usuário, expor o app sem senha deixaria a biblioteca aberta a qualquer pessoa.
  console.error('Defina ACCESS_PASSWORD em produção (ou OPEN_ACCESS=true para deixar o app aberto de propósito).');
  process.exit(1);
}
if (config.isProduction && !config.accessPassword) {
  console.warn('ATENÇÃO: app aberto, sem senha (OPEN_ACCESS=true). Qualquer pessoa com o link pode alterar a biblioteca.');
}

const app = createDefaultApp(config);

app.listen(config.port, () => {
  console.log(`SavePoint API rodando em http://localhost:${config.port}`);
  console.log(config.databaseUrl ? 'Jogos salvos no PostgreSQL.' : `Jogos salvos em ${config.dataFile}`);
});
