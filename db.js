// db.js
// Funções simples de banco de dados (SQLite) para o Gravador de Notas de Voz.
// Guardamos cada nota de voz com: id, titulo, categoria, caminho_do_arquivo e data.

// Cria a tabela caso ela ainda não exista. Chamamos isso uma vez,
// quando o app abre (veja o <SQLiteProvider onInit={criarTabela}> no App.js).
export async function criarTabela(db) {
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS notas_voz (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      titulo TEXT NOT NULL,
      categoria TEXT,
      caminho_do_arquivo TEXT NOT NULL,
      data TEXT NOT NULL
    );
  `);
}

// CREATE - insere uma nova nota de voz no banco.
export async function salvarNota(db, { titulo, categoria, caminho_do_arquivo, data }) {
  await db.runAsync(
    'INSERT INTO notas_voz (titulo, categoria, caminho_do_arquivo, data) VALUES (?, ?, ?, ?)',
    titulo,
    categoria,
    caminho_do_arquivo,
    data
  );
}

// READ - retorna todas as notas, da mais nova para a mais antiga.
export async function listarNotas(db) {
  return db.getAllAsync('SELECT * FROM notas_voz ORDER BY id DESC');
}

// UPDATE - renomeia o título e/ou a categoria de uma nota existente.
export async function atualizarNota(db, id, titulo, categoria) {
  await db.runAsync(
    'UPDATE notas_voz SET titulo = ?, categoria = ? WHERE id = ?',
    titulo,
    categoria,
    id
  );
}

// DELETE - apaga o registro do banco (o arquivo de áudio é apagado à parte).
export async function excluirNota(db, id) {
  await db.runAsync('DELETE FROM notas_voz WHERE id = ?', id);
}
