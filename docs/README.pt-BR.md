# IFFar Cards

PWA de estudo para o concurso do IFFar (Analista de TI – Desenvolvedor Python, prova em 31/01/2027). Flashcards com repetição espaçada e questões comentadas, 100% offline depois da primeira abertura.

## Publicar

1. Crie um repositório no GitHub e envie esta pasta para a branch `main`.
2. Em **Settings → Pages → Source**, escolha **GitHub Actions**.
3. Em **Actions**, rode "Deploy to GitHub Pages" (ou faça um push). O endereço aparece no fim da execução.

No plano grátis do GitHub, o Pages exige repositório público. O repositório tem só questões e código; suas respostas ficam no aparelho.

## Instalar no iPhone

1. Abra o endereço no **Safari** e espere o aviso "Pronto para usar sem internet".
2. Toque em **Compartilhar → Adicionar à Tela de Início**.
3. Passe a usar **sempre pelo ícone**. O app instalado guarda os dados separado do Safari.

**Testar em modo avião:** abra uma vez pelo ícone com internet, feche o app, ligue o modo avião e abra de novo. Revise um card, feche e reabra: a fila deve continuar de onde parou.

## Rodar no computador

Node 22.18 ou mais novo.

```
npm install
npm run dev      # desenvolvimento
npm test         # testes
npm run build    # gera dist/
```

## Conteúdo

Tudo sai de `conteudo/`, e `npm run dados` gera `public/dados.json`.

| Arquivo | O que é |
| --- | --- |
| `simulado1.yaml` a `simulado3.yaml` | 150 questões |
| `cards-legislacao.json` | 179 cards |
| `cards-especificas.json` | 147 cards |
| `cards-portugues.json` | 32 cards |

- **Acrescentar a reserva:** coloque `reserva.yaml` na pasta, no mesmo formato. O conversor cria os ids `r-q01`, `r-q02`…
- **Os ids vêm da posição no arquivo.** Acrescente questões no fim; trocar a ordem trocaria o histórico de lugar.
- **Cards gerados no chat do Claude:** cole o JSON em Ajustes → Colar JSON, ou salve em `conteudo/`.
- **Mudar o conteúdo publicado:** edite os arquivos e faça push. Ao publicar conteúdo novo, o app atualiza por id e mantém agenda e respostas.

### De onde veio

Os YAML foram reconstruídos do artifact "Simulados e mapas mentais – IFFar". Os cards saíram dos 15 mapas mentais e dos comentários das questões de Legislação, e parte dos artigos foi conferida no Planalto em 24/12/2026.

### Correções em relação ao original

Nenhum gabarito mudou.

| Questão | Correção |
| --- | --- |
| s1-q12 | Comentário: a EC 138/2025 permite ao professor acumular com cargo de qualquer natureza |
| s2-q24 | Comentário: o Colégio de Dirigentes está no art. 10, §2º |
| s3-q21 | Comentário: resistir a pressões é a alínea "i" |
| s3-q25 | Comentário: o ensino médio tem 1.000 horas anuais (Lei 14.945/2024) |
| s2-q31, s2-q48 | Alternativas: `---` tinha virado travessão e não batia com a saída real |
| s1-q49 | Comentário: `rw-r--r--`, mesmo problema |
| s2-q28, s2-q39, s3-q29 | Alternativas: aspas de código |

## O que o app faz

- **Início:** fila do dia, calendário de dias estudados e avisos (cards atrasados, simulado em andamento, backup com mais de 7 dias).
- **Cards:** revisão com FSRS, desfazer, criar, editar, tirar da fila, excluir e procurar.
- **Questões:** treino por matéria, assunto e situação. Um erro vira card, que entra na fila de amanhã.
- **Simulado:** os 3 prontos na ordem original ou um sorteado (10 POR + 15 LEG + 25 ESP), com 3h30, grade e marcação para revisar. A correção confere os 50 pontos e os mínimos 2/2/5.
- **Estatísticas:** acerto por matéria e assunto, do pior para o melhor, e histórico dos simulados.
- **Ajustes** (botão no Início): ritmo diário, simulados fora do treino, importação de JSON e CSV com prévia, prompt para gerar cards no chat e backup.

### CSV

Colunas `frente;verso;mat;tema`, com ou sem cabeçalho. Ponha entre aspas o campo que tiver ponto e vírgula. Também aceita colar direto da planilha e arquivo salvo pelo Excel. Importar a mesma frente de novo atualiza o card em vez de duplicar.

## Decisões

- **Teto de intervalo:** antes da prova, nenhum card fica fora por mais que metade dos dias que faltam, para voltar pelo menos uma vez (`src/agenda.ts`).
- **20 cards novos por dia**, ajustável. Os 358 terminam em 18 dias. Card de erro não conta nesse limite.
- **Simulados 2 e 3 fora do treino** até você entregá-los ou liberar em Ajustes.
- **Estatística por assunto:** quase todo tema tem uma questão só e nunca chegaria às 3 respostas do ranking. `src/assuntos.ts` junta os temas nos blocos do edital, e cada assunto abre a lista dos temas.
- **Questões do dia:** até 3 erros antigos, até 4 inéditas dos assuntos mais fracos, e o resto misturado por matéria (`src/fila-questoes.ts`).
- **Cronômetro:** calculado pelo horário de início, então corre com o app fechado. Se o tempo acaba, a entrega vale no limite das 3h30.
- **Em branco** conta como erro na nota, mas não entra na estatística por assunto.
- **Edição sua não se perde:** atualizar o conteúdo ou importar um backup antigo não desfaz o que você editou nem traz de volta o que excluiu.
- **ts-fsrs 5:** a versão 6 exige Node 24.

## Lembrete diário

O app avisa dentro dele, quando você abre. Notificação com o app fechado (web push) precisaria de:

1. um servidor, mesmo pequeno (um Cloudflare Worker com agendamento serve), que dispare o envio todo dia;
2. um par de chaves VAPID e um lugar para guardar a inscrição do aparelho;
3. sua permissão, pedida por um botão no app já instalado na tela inicial.

Um lembrete recorrente no app Lembretes do iPhone dá o mesmo resultado sem nada disso.

## Congelamento

A partir de 15/01, só correção de erro.
