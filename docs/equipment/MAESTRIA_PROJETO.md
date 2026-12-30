# Maestria de armas: projeto

Auditoria: `MAESTRIA_AUDITORIA.md`. Números: `src/data/movesets.ts`. Regras: `src/sim/swing.ts`. Este arquivo foi escrito antes do código e corrigido depois dele.

## 1. Um golpe
`preparação → ativo → recuperação`. Cada golpe é uma linha de dados: dano, tempos, forma da área, avanço, empurrão, equilíbrio,
mana, crítico, caminho da arma, marca e som. A velocidade de golpe encurta os três tempos.

- **Preparação:** a mira ainda segue o jogador. Esquivar cancela o golpe.
- **Ativo:** a direção trava. A área anda com a lâmina: num corte, só é atingido quem a lâmina já alcançou. Cada inimigo conta uma
  vez por golpe, salvo golpes de vários acertos escritos assim.
- **Recuperação:** magia e esquiva podem cortar; outro golpe não. Golpe carregado só libera magia na metade.
- Magia pedida na preparação ou no ativo espera (até 0,2 s), não se perde.

## 2. Sequência e golpe carregado
Três golpes; o terceiro finaliza. Depois da recuperação há 0,45 s para continuar. Botão apertado até 0,15 s antes conta. Esquivar na
recuperação **mantém** a sequência. O primeiro golpe sai sempre ao apertar; continuar segurando junta força, soltar libera. Meia
força vale metade do bônus; pouca força vira golpe comum. Força cheia por 0,5 s se solta sozinha. Dano forte (12 % da vida)
interrompe a preparação e a carga, menos com machado.

## 3. Seis categorias
| | Sequência | Carregado | Regra da categoria | Fraqueza |
|---|---|---|---|---|
| **Espada** | corte, volta, golpe de cima | giro inteiro | magia apronta a lâmina: +50 % | nada extremo |
| **Adagas** | estocada, estocada, corte duplo | investida que atravessa | acertos seguidos somam crítico | alcance |
| **Machado** | lado, volta, impacto no chão à frente | pancada em círculo | junta força sem ser interrompido, com 20 % menos dano; +25 % em quem está desequilibrado, congelado, atordoado ou enraizado | lento, recuperação longa |
| **Lança** | estocada, estocada, avanço | linha de 5,6 m | ponta causa +35 % | cercado, só acerta em linha |
| **Cajado** | raio, raio, pulso que empurra | orbe que explode (mana) | raios levam o elemento da última magia; acerto fortalece a próxima | dano baixo |
| **Grimório** | runa, runa, leitura que detona as marcas | círculo rúnico no alvo (mana) | runas marcam, até 3 por inimigo; reação devolve mana | dano só vem com a leitura |

## 4. Elementos
Só com fonte real: a propriedade de elemento sorteada na arma entra na **finalização e no carregado**; o cajado canaliza a última
magia; a Selvage Saber leva o elemento quando aprontada. O dano passa pelo caminho comum, então reações e resistências valem.

## 5. Armas lendárias mudam a sequência
A tela da peça e a comparação dizem essa mudança com palavras (`moveText`), à parte da regra da arma.

| Arma | Mudança |
|---|---|
| Lâmina Sanguínea | finalização vira um giro que cura |
| Os Corta-Fios | ganham um quarto golpe, de três cortes |
| Catalisador do Vazio | orbe arrasta quem está perto |
| Códice da Tempestade | círculo chama raios |
| A Agulha do Tear | linha carregada de 7,5 m |
| O Último Veredito (machado) | golpe carregado cheio solta uma segunda onda, maior |

## 6. Arma na mão
A arma tem um caminho no espaço do herói; os braços são resolvidos até o cabo (dois ossos por braço). Vale para qualquer
proporção, e a lâmina aponta para onde a área está. Lança, machado e cajado usam as duas mãos; adagas, uma em cada; grimório,
a esquerda. O que o herói já carrega (chave, agulha, livro, lançadeira) some enquanto a mão está ocupada e volta depois.

- **Pés:** cada categoria tem uma base (`stance`): qual pé vai à frente, abertura e quanto o quadril baixa. Vale durante o golpe e 0,5 s
  depois.
- **Chão:** nenhuma ponta passa do piso; a arma se inclina antes disso.
- **Guardada:** no Lar, do mesmo tamanho que tem na mão. Espada, machado, lança e cajado nas costas; adagas e grimório na cintura.

## 7. Para criar uma arma nova
Uma linha em `gear.ts` (e, se mudar golpes, `moves`), um modelo e uma pintura. Categoria nova: uma sequência em `movesets.ts`, uma
pose de guarda e uma marca. Nenhuma regra pergunta pelo nome da arma.

## 8. Aceite
1. Sem arma, o golpe é idêntico ao anterior. 2. Cada categoria tem três golpes e um carregado, com áreas testadas. 3. Área e lâmina
coincidem durante o ativo. 4. Um inimigo não leva o mesmo golpe duas vezes. 5. Janela, espera do botão, cortes e interrupção
testados. 6. Mão no cabo a menos de 3 cm nos seis heróis, em todas as fases. 7. Troca de arma sem golpe residual. 8. Nenhuma categoria
domina: dano por segundo contra um alvo dentro de ±25 % entre as de corpo a corpo, e as mágicas abaixo. 9. Mesma semente, mesmo resultado.
