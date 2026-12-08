// App.js
// Gravador de Notas de Voz
// -------------------------------------------------------------
// App feito para a disciplina de Mobile: grava notas de voz (com
// título e categoria), guarda os dados no SQLite e permite ouvir,
// renomear e excluir cada gravação.
//
// Tudo fica num arquivo só pra ficar mais fácil de acompanhar o
// fluxo completo (permissões -> gravar -> salvar -> listar -> tocar
// -> renomear/excluir). A parte do banco de dados (db.js) foi
// separada só pra não misturar SQL com a tela.

import { useEffect, useState } from 'react';
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { SQLiteProvider, useSQLiteContext } from 'expo-sqlite';
import * as FileSystem from 'expo-file-system/legacy';
import * as MediaLibrary from 'expo-media-library';
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';

import { atualizarNota, criarTabela, excluirNota, listarNotas, salvarNota } from './db';

// Pasta onde os áudios gravados ficam guardados dentro do app.
const PASTA_AUDIOS = FileSystem.documentDirectory + 'notas_voz/';

// =================================================================
// COMPONENTE RAIZ: só prepara o banco de dados e a área segura da
// tela (pra não ficar atrás da barra de status/notificações).
// =================================================================
export default function App() {
  return (
    <SafeAreaProvider>
      <SQLiteProvider databaseName="notas_voz.db" onInit={criarTabela}>
        <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
          <Tela />
        </SafeAreaView>
      </SQLiteProvider>
    </SafeAreaProvider>
  );
}

// =================================================================
// TELA PRINCIPAL: alterna entre "lista" (notas salvas) e "gravar"
// (formulário de nova gravação).
// =================================================================
function Tela() {
  const db = useSQLiteContext();

  // 1) ESTADOS -----------------------------------------------------
  const [modo, setModo] = useState('lista'); // 'lista' ou 'gravar'
  const [notas, setNotas] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [notaEditando, setNotaEditando] = useState(null); // nota sendo renomeada

  // campos do formulário de gravação
  const [titulo, setTitulo] = useState('');
  const [categoria, setCategoria] = useState('');
  const [uriGravada, setUriGravada] = useState(null);

  // 2) BANCO DE DADOS: carregar a lista sempre que o app abre ------
  useEffect(() => {
    carregarNotas();
  }, []);

  async function carregarNotas() {
    setCarregando(true);
    const lista = await listarNotas(db);
    setNotas(lista);
    setCarregando(false);
  }

  // 3) GRAVADOR (expo-audio) ----------------------------------------
  const gravador = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const estadoGravador = useAudioRecorderState(gravador, 200);

  async function iniciarGravacao() {
    // Pede permissão de microfone (obrigatória) e de armazenamento
    // (biblioteca de mídia) antes de começar a gravar.
    const permissaoMic = await AudioModule.requestRecordingPermissionsAsync();
    if (!permissaoMic.granted) {
      Alert.alert('Permissão necessária', 'Preciso acessar o microfone para gravar.');
      return;
    }
    try {
      await MediaLibrary.requestPermissionsAsync(false, ['photo', 'video']);
    } catch (erro) {
      console.warn('Permissão de armazenamento não concedida:', erro);
    }

    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await gravador.prepareToRecordAsync();
    gravador.record();
    setUriGravada(null);
  }

  async function pararGravacao() {
    await gravador.stop();
    setUriGravada(gravador.uri);
  }

  // 4) REPRODUTOR (um só player compartilhado pela lista) -----------
  const player = useAudioPlayer(null);
  const statusPlayer = useAudioPlayerStatus(player);
  const [idTocando, setIdTocando] = useState(null);

  useEffect(() => {
    if (statusPlayer.didJustFinish) {
      player.seekTo(0);
      setIdTocando(null);
    }
  }, [statusPlayer.didJustFinish]);

  function tocarOuPausar(nota) {
    if (idTocando === nota.id) {
      statusPlayer.playing ? player.pause() : player.play();
      return;
    }
    player.replace({ uri: nota.caminho_do_arquivo });
    setIdTocando(nota.id);
    player.play();
  }

  function pararReproducao() {
    player.pause();
    player.seekTo(0);
  }

  // 5) CRUD: salvar, renomear e excluir ------------------------------
  async function salvarNovaNota() {
    if (!uriGravada) {
      Alert.alert('Grave um áudio', 'Grave a nota de voz antes de salvar.');
      return;
    }
    if (!titulo.trim()) {
      Alert.alert('Título obrigatório', 'Dê um título para a nota.');
      return;
    }

    // Copia o áudio (que fica numa pasta temporária) pra uma pasta
    // fixa dentro do app, pra garantir que ele não some depois.
    const infoPasta = await FileSystem.getInfoAsync(PASTA_AUDIOS);
    if (!infoPasta.exists) {
      await FileSystem.makeDirectoryAsync(PASTA_AUDIOS, { intermediates: true });
    }
    const nomeArquivo = `${Date.now()}.m4a`;
    const destino = PASTA_AUDIOS + nomeArquivo;
    await FileSystem.copyAsync({ from: uriGravada, to: destino });

    await salvarNota(db, {
      titulo: titulo.trim(),
      categoria: categoria.trim() || 'Geral',
      caminho_do_arquivo: destino,
      data: new Date().toISOString(),
    });

    setTitulo('');
    setCategoria('');
    setUriGravada(null);
    setModo('lista');
    carregarNotas();
  }

  async function confirmarRenomear(novoTitulo, novaCategoria) {
    await atualizarNota(db, notaEditando.id, novoTitulo, novaCategoria);
    setNotaEditando(null);
    carregarNotas();
  }

  function pedirConfirmacaoExclusao(nota) {
    Alert.alert('Excluir nota de voz', `Excluir "${nota.titulo}"?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: async () => {
          if (idTocando === nota.id) {
            player.pause();
            setIdTocando(null);
          }
          await excluirNota(db, nota.id);
          await FileSystem.deleteAsync(nota.caminho_do_arquivo, { idempotent: true });
          carregarNotas();
        },
      },
    ]);
  }

  // 6) INTERFACE ------------------------------------------------------
  if (modo === 'gravar') {
    return (
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.container}>
          <Text style={styles.titulo1}>Nova nota de voz</Text>

          <Text style={styles.rotulo}>Título</Text>
          <TextInput style={styles.input} value={titulo} onChangeText={setTitulo} placeholder="Ex.: Ideia pro trabalho" />

          <Text style={styles.rotulo}>Categoria</Text>
          <TextInput style={styles.input} value={categoria} onChangeText={setCategoria} placeholder="Ex.: Estudos, Pessoal..." />

          <View style={styles.areaGravacao}>
            <Text style={styles.tempo}>
              {formatarTempo((estadoGravador.durationMillis || 0) / 1000)}
            </Text>
            <Pressable
              style={[styles.botao, estadoGravador.isRecording ? styles.botaoParar : styles.botaoGravar]}
              onPress={estadoGravador.isRecording ? pararGravacao : iniciarGravacao}
            >
              <Text style={styles.botaoTexto}>
                {estadoGravador.isRecording ? '⏹ Parar gravação' : '⏺ Iniciar gravação'}
              </Text>
            </Pressable>
            {uriGravada && !estadoGravador.isRecording && (
              <Text style={styles.sucesso}>Áudio gravado! Confira o título e salve.</Text>
            )}
          </View>

          <View style={styles.linhaBotoes}>
            <Pressable style={[styles.botaoSecundario]} onPress={() => setModo('lista')}>
              <Text style={styles.botaoSecundarioTexto}>Cancelar</Text>
            </Pressable>
            <Pressable style={[styles.botao, styles.botaoSalvar]} onPress={salvarNovaNota}>
              <Text style={styles.botaoTexto}>Salvar</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    );
  }

  // modo === 'lista'
  return (
    <View style={styles.flex}>
      <View style={styles.cabecalho}>
        <Text style={styles.titulo1}>Minhas notas de voz</Text>
        <Pressable style={styles.botaoNovo} onPress={() => setModo('gravar')}>
          <Text style={styles.botaoNovoTexto}>+ Nova gravação</Text>
        </Pressable>
      </View>

      <FlatList
        data={notas}
        keyExtractor={(item) => String(item.id)}
        refreshing={carregando}
        onRefresh={carregarNotas}
        contentContainerStyle={{ paddingBottom: 20 }}
        ListEmptyComponent={
          !carregando && (
            <Text style={styles.vazio}>Nenhuma nota ainda. Toque em "Nova gravação" pra criar a primeira!</Text>
          )
        }
        renderItem={({ item }) => {
          const tocandoEsse = idTocando === item.id;
          return (
            <View style={styles.cartao}>
              <Text style={styles.cartaoTitulo}>{item.titulo}</Text>
              <Text style={styles.cartaoMeta}>
                {item.categoria} · {new Date(item.data).toLocaleString('pt-BR')}
              </Text>

              {tocandoEsse && (
                <Text style={styles.cartaoTempo}>
                  {formatarTempo(statusPlayer.currentTime)} / {formatarTempo(statusPlayer.duration)}
                </Text>
              )}

              <View style={styles.cartaoBotoes}>
                <Pressable style={styles.botaoPequeno} onPress={() => tocarOuPausar(item)}>
                  <Text style={styles.botaoPequenoTexto}>
                    {tocandoEsse && statusPlayer.playing ? '⏸ Pausar' : '▶ Reproduzir'}
                  </Text>
                </Pressable>
                {tocandoEsse && (
                  <Pressable style={styles.botaoPequeno} onPress={pararReproducao}>
                    <Text style={styles.botaoPequenoTexto}>⏹ Parar</Text>
                  </Pressable>
                )}
                <Pressable style={styles.botaoPequeno} onPress={() => setNotaEditando(item)}>
                  <Text style={styles.botaoPequenoTexto}>✏️ Renomear</Text>
                </Pressable>
                <Pressable
                  style={[styles.botaoPequeno, styles.botaoExcluir]}
                  onPress={() => pedirConfirmacaoExclusao(item)}
                >
                  <Text style={[styles.botaoPequenoTexto, styles.botaoExcluirTexto]}>🗑 Excluir</Text>
                </Pressable>
              </View>
            </View>
          );
        }}
      />

      <ModalRenomear
        nota={notaEditando}
        onCancelar={() => setNotaEditando(null)}
        onConfirmar={confirmarRenomear}
      />
    </View>
  );
}

// =================================================================
// Modal simples de renomear/editar categoria (parte do CRUD: Update)
// =================================================================
function ModalRenomear({ nota, onCancelar, onConfirmar }) {
  const [titulo, setTitulo] = useState('');
  const [categoria, setCategoria] = useState('');

  useEffect(() => {
    if (nota) {
      setTitulo(nota.titulo);
      setCategoria(nota.categoria);
    }
  }, [nota]);

  return (
    <Modal visible={!!nota} transparent animationType="fade" onRequestClose={onCancelar}>
      <View style={styles.modalFundo}>
        <View style={styles.modalCartao}>
          <Text style={styles.titulo1}>Renomear nota</Text>
          <Text style={styles.rotulo}>Título</Text>
          <TextInput style={styles.input} value={titulo} onChangeText={setTitulo} />
          <Text style={styles.rotulo}>Categoria</Text>
          <TextInput style={styles.input} value={categoria} onChangeText={setCategoria} />
          <View style={styles.linhaBotoes}>
            <Pressable style={styles.botaoSecundario} onPress={onCancelar}>
              <Text style={styles.botaoSecundarioTexto}>Cancelar</Text>
            </Pressable>
            <Pressable
              style={[styles.botao, styles.botaoSalvar]}
              onPress={() => onConfirmar(titulo.trim(), categoria.trim() || 'Geral')}
            >
              <Text style={styles.botaoTexto}>Salvar</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

// Função auxiliar: transforma segundos em "00:00"
function formatarTempo(segundos) {
  if (!segundos || isNaN(segundos)) return '00:00';
  const min = Math.floor(segundos / 60);
  const seg = Math.floor(segundos % 60);
  return `${min.toString().padStart(2, '0')}:${seg.toString().padStart(2, '0')}`;
}

// =================================================================
// 7) ESTILOS
// =================================================================
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f5f6f8' },
  flex: { flex: 1 },
  container: { padding: 20 },
  cabecalho: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
  },
  titulo1: { fontSize: 22, fontWeight: 'bold', marginBottom: 10 },
  rotulo: { fontSize: 13, fontWeight: '600', color: '#444', marginTop: 10, marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 16,
    backgroundColor: '#fff',
  },
  areaGravacao: { alignItems: 'center', marginTop: 30, marginBottom: 10 },
  tempo: { fontSize: 32, marginBottom: 16 },
  botao: { paddingVertical: 14, paddingHorizontal: 24, borderRadius: 999 },
  botaoGravar: { backgroundColor: '#2563eb' },
  botaoParar: { backgroundColor: '#dc2626' },
  botaoSalvar: { backgroundColor: '#16a34a', flex: 1 },
  botaoTexto: { color: '#fff', fontWeight: 'bold', textAlign: 'center' },
  sucesso: { marginTop: 12, color: '#16a34a', fontWeight: '600' },
  linhaBotoes: { flexDirection: 'row', gap: 12, marginTop: 20 },
  botaoSecundario: {
    flex: 1,
    backgroundColor: '#eee',
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
  },
  botaoSecundarioTexto: { fontWeight: '600', color: '#333' },
  botaoNovo: { backgroundColor: '#2563eb', paddingVertical: 8, paddingHorizontal: 14, borderRadius: 999 },
  botaoNovoTexto: { color: '#fff', fontWeight: 'bold', fontSize: 13 },
  vazio: { textAlign: 'center', color: '#777', marginTop: 40, paddingHorizontal: 30 },
  cartao: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 16,
    marginHorizontal: 16,
    marginVertical: 6,
  },
  cartaoTitulo: { fontSize: 17, fontWeight: 'bold' },
  cartaoMeta: { fontSize: 12, color: '#777', marginTop: 4 },
  cartaoTempo: { marginTop: 8, color: '#444' },
  cartaoBotoes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  botaoPequeno: { backgroundColor: '#f1f3f5', paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8 },
  botaoPequenoTexto: { fontSize: 13, fontWeight: '600', color: '#333' },
  botaoExcluir: { backgroundColor: '#fee2e2' },
  botaoExcluirTexto: { color: '#b91c1c' },
  modalFundo: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: 24 },
  modalCartao: { backgroundColor: '#fff', borderRadius: 16, padding: 20 },
});
