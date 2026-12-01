import 'dotenv/config';
import { envSchema } from './env-schema';

const result = envSchema.safeParse(process.env);

// Falha na inicialização: a API não sobe com configuração inválida.
// Só os nomes e as mensagens são impressos, nunca os valores.
if (!result.success) {
  console.error('❌ Variáveis de ambiente inválidas:');
  for (const issue of result.error.issues) {
    console.error(`  - ${issue.path.join('.')}: ${issue.message}`);
  }
  process.exit(1);
}

export const env = result.data;
