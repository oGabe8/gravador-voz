# 🎙️ Gravador de Notas de Voz

Projeto da disciplina de **Mobile** - Projeto Prático: Aplicativo Mobile (SQLite + Recursos de Áudio).

Aplicativo em **React Native + Expo** que permite gravar notas de voz com
título e categoria, listá-las, reproduzi-las, renomeá-las e excluí-las. Os
metadados ficam salvos em um banco **SQLite** local e o áudio fica salvo no
armazenamento do próprio aparelho.

## 🧱 Tecnologias

- [Expo](https://expo.dev) SDK 58 + React Native 0.88
- [`expo-audio`](https://docs.expo.dev/versions/latest/sdk/audio/) — gravação e reprodução de áudio
- [`expo-sqlite`](https://docs.expo.dev/versions/latest/sdk/sqlite/) — banco de dados local (CRUD)
- [`expo-file-system`](https://docs.expo.dev/versions/latest/sdk/filesystem/) — salvar o arquivo de áudio gravado
- [`expo-media-library`](https://docs.expo.dev/versions/latest/sdk/media-library/) — permissão de acesso ao armazenamento

## 📁 Estrutura

```
App.js    # Toda a interface e a lógica do app (gravar, listar, tocar, renomear, excluir)
db.js     # Funções do banco de dados SQLite (criar tabela e CRUD)
app.json  # Configurações do app e permissões (microfone/armazenamento)
```
