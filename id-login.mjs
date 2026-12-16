// O Supabase é compartilhado. Separar o espaço de nomes evita reutilizar contas de outros aplicativos.
// Este identificador não é uma senha. A autorização sempre usa o UUID confirmado pelo servidor.
export async function loginTV(email) {
  const canonico = 'pfo.tv/' + email.trim().toLowerCase();
  const hash = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonico));
  const id = Array.from(new Uint8Array(hash).slice(0,24),n=>n.toString(16).padStart(2,'0')).join('');
  return 'tv-' + id + '@pfo.example.invalid';
}
