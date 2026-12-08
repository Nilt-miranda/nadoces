// No Windows o emulador do Firestore (java.exe) às vezes continua aberto depois que
// os testes terminam, e a próxima rodada falha com "port taken". Este script fecha
// só processos java.exe que estejam escutando nas portas do emulador.
import { execSync } from 'node:child_process';

if (process.platform === 'win32') {
  const PORTAS = [8085, 9099, 4000, 4400, 4500, 9150];
  const pids = new Set();
  for (const linha of execSync('netstat -ano', { encoding: 'utf8' }).split('\n')) {
    const [, local, , estado, pid] = linha.trim().split(/\s+/);
    if (estado === 'LISTENING' && PORTAS.some((p) => local?.endsWith(`:${p}`))) pids.add(pid);
  }
  for (const pid of pids) {
    const nome = execSync(`tasklist /FI "PID eq ${pid}" /FO CSV /NH`, { encoding: 'utf8' }).split(',')[0].replaceAll('"', '');
    if (nome.toLowerCase() === 'java.exe') {
      execSync(`taskkill /PID ${pid} /F`, { stdio: 'ignore' });
      console.log(`Emulador que tinha ficado aberto foi fechado (PID ${pid}).`);
    }
  }
}
