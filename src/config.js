// Dados do negócio e opções do site. Edite aqui sem mexer no resto do código.

export const WHATSAPP_NUMBER = '5521990094589';
export const WHATSAPP_DISPLAY = '(21) 99009-4589';

// Motos mais vendidas do Brasil em 2025 (Fenabrave) + modelos com painel digital
// que costumam chegar para reparo. Ajuste conforme o que o Magno atende.
export const MODELOS = [
  'Honda CG 160',
  'Honda Biz 125',
  'Honda Pop 110i',
  'Honda NXR 160 Bros',
  'Honda CB 300F Twister',
  'Honda PCX 160',
  'Honda XRE 190',
  'Honda XRE 300',
  'Honda CB 500',
  'Honda Hornet',
  'Yamaha Fazer 250',
  'Yamaha Factor 150',
  'Yamaha Lander 250',
  'Yamaha NMax 160',
  'Yamaha XJ6',
  'Yamaha MT-03',
];

// Sintomas: cada um simula o defeito no painel 3D enquanto a pessoa escolhe.
export const SINTOMAS = [
  { id: 'apagado', label: 'Apagou de vez', msg: 'apagou de vez' },
  { id: 'segmentos', label: 'Números pela metade', msg: 'números/segmentos falhando' },
  { id: 'escura', label: 'Tela escura ou manchada', msg: 'tela escura ou manchada' },
  { id: 'embacado', label: 'Embaçado por dentro', msg: 'embaçado/com umidade por dentro' },
  { id: 'luz', label: 'Luz fraca ou piscando', msg: 'iluminação fraca ou piscando' },
  { id: 'travado', label: 'Velocímetro ou conta-giros parado', msg: 'velocímetro/conta-giros sem marcar' },
];

export const CORES = [
  { id: 'gelo', nome: 'Branco gelo', hex: '#d6f1ff' },
  { id: 'azul', nome: 'Azul', hex: '#2f7dff' },
  { id: 'ciano', nome: 'Ciano', hex: '#18e0ff' },
  { id: 'verde', nome: 'Verde', hex: '#3dff7a' },
  { id: 'ambar', nome: 'Âmbar', hex: '#ffb21a' },
  { id: 'vermelho', nome: 'Vermelho', hex: '#ff2d2d' },
  { id: 'roxo', nome: 'Roxo', hex: '#a35cff' },
  { id: 'rosa', nome: 'Rosa', hex: '#ff4fbf' },
];

export const DISPLAYS = [
  { id: 'neg', nome: 'Negativo', desc: 'fundo preto, números acesos' },
  { id: 'pos', nome: 'Positivo', desc: 'fundo aceso, números escuros' },
];

export const ESCALAS = [
  { id: 'magno', nome: 'Verde, amarelo e vermelho' },
  { id: 'mono', nome: 'Mesma cor da iluminação' },
];
