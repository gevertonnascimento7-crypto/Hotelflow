/**
 * Referências de saúde. Valores nutricionais são APROXIMADOS por 100 g (ou 100 ml), baseados em
 * tabelas brasileiras de composição de alimentos; variam com marca e preparo. Confira o rótulo.
 */

export const COMMON_EXERCISES: { name: string; muscle_group: string; equipment?: string }[] = [
  { name: "Supino reto", muscle_group: "chest", equipment: "Barra" },
  { name: "Supino inclinado com halteres", muscle_group: "chest", equipment: "Halteres" },
  { name: "Crucifixo", muscle_group: "chest", equipment: "Halteres" },
  { name: "Flexão de braço", muscle_group: "chest", equipment: "Peso corporal" },
  { name: "Puxada frontal", muscle_group: "back", equipment: "Polia" },
  { name: "Remada curvada", muscle_group: "back", equipment: "Barra" },
  { name: "Remada baixa", muscle_group: "back", equipment: "Polia" },
  { name: "Barra fixa", muscle_group: "back", equipment: "Peso corporal" },
  { name: "Desenvolvimento com halteres", muscle_group: "shoulders", equipment: "Halteres" },
  { name: "Elevação lateral", muscle_group: "shoulders", equipment: "Halteres" },
  { name: "Rosca direta", muscle_group: "biceps", equipment: "Barra" },
  { name: "Rosca alternada", muscle_group: "biceps", equipment: "Halteres" },
  { name: "Tríceps na polia", muscle_group: "triceps", equipment: "Polia" },
  { name: "Tríceps francês", muscle_group: "triceps", equipment: "Halter" },
  { name: "Agachamento livre", muscle_group: "legs", equipment: "Barra" },
  { name: "Leg press", muscle_group: "legs", equipment: "Máquina" },
  { name: "Cadeira extensora", muscle_group: "legs", equipment: "Máquina" },
  { name: "Mesa flexora", muscle_group: "legs", equipment: "Máquina" },
  { name: "Levantamento terra", muscle_group: "back", equipment: "Barra" },
  { name: "Afundo", muscle_group: "glutes", equipment: "Halteres" },
  { name: "Elevação pélvica", muscle_group: "glutes", equipment: "Barra" },
  { name: "Panturrilha em pé", muscle_group: "calves", equipment: "Máquina" },
  { name: "Prancha", muscle_group: "core", equipment: "Peso corporal" },
  { name: "Abdominal", muscle_group: "core", equipment: "Peso corporal" },
  { name: "Esteira", muscle_group: "cardio", equipment: "Esteira" },
  { name: "Bicicleta ergométrica", muscle_group: "cardio", equipment: "Bicicleta" },
];

export const REFERENCE_FOODS: { name: string; portion_g: number; portion_label: string; kcal: number; protein: number; carbs: number; fat: number }[] = [
  { name: "Arroz branco cozido", portion_g: 100, portion_label: "100 g (≈ 4 colheres de sopa)", kcal: 128, protein: 2.5, carbs: 28.1, fat: 0.2 },
  { name: "Feijão carioca cozido", portion_g: 100, portion_label: "100 g (≈ 1 concha)", kcal: 76, protein: 4.8, carbs: 13.6, fat: 0.5 },
  { name: "Peito de frango grelhado", portion_g: 100, portion_label: "100 g", kcal: 159, protein: 32, carbs: 0, fat: 2.5 },
  { name: "Patinho bovino grelhado", portion_g: 100, portion_label: "100 g", kcal: 219, protein: 35.9, carbs: 0, fat: 7.3 },
  { name: "Tilápia grelhada", portion_g: 100, portion_label: "100 g", kcal: 128, protein: 26, carbs: 0, fat: 2.7 },
  { name: "Ovo de galinha cozido", portion_g: 50, portion_label: "1 unidade (≈ 50 g)", kcal: 73, protein: 6.7, carbs: 0.3, fat: 4.8 },
  { name: "Pão francês", portion_g: 50, portion_label: "1 unidade (≈ 50 g)", kcal: 150, protein: 4, carbs: 29.3, fat: 1.6 },
  { name: "Cuscuz de milho cozido", portion_g: 100, portion_label: "100 g", kcal: 113, protein: 2.2, carbs: 25.3, fat: 0.7 },
  { name: "Tapioca (goma pronta)", portion_g: 50, portion_label: "1 tapioca média (≈ 50 g de goma)", kcal: 120, protein: 0, carbs: 30, fat: 0 },
  { name: "Macarrão cozido", portion_g: 100, portion_label: "100 g", kcal: 102, protein: 3.4, carbs: 19.9, fat: 1.2 },
  { name: "Batata-doce cozida", portion_g: 100, portion_label: "100 g", kcal: 77, protein: 0.6, carbs: 18.4, fat: 0.1 },
  { name: "Aveia em flocos", portion_g: 30, portion_label: "3 colheres de sopa (≈ 30 g)", kcal: 118, protein: 4.2, carbs: 20, fat: 2.6 },
  { name: "Banana-prata", portion_g: 70, portion_label: "1 unidade média (≈ 70 g)", kcal: 69, protein: 0.9, carbs: 18.2, fat: 0.1 },
  { name: "Maçã", portion_g: 130, portion_label: "1 unidade média (≈ 130 g)", kcal: 73, protein: 0.4, carbs: 19.8, fat: 0 },
  { name: "Leite integral", portion_g: 200, portion_label: "1 copo (200 ml)", kcal: 122, protein: 6.4, carbs: 9.4, fat: 6.6 },
  { name: "Iogurte natural integral", portion_g: 170, portion_label: "1 pote (170 g)", kcal: 87, protein: 7, carbs: 3.2, fat: 5.1 },
  { name: "Queijo minas frescal", portion_g: 30, portion_label: "1 fatia (≈ 30 g)", kcal: 79, protein: 5.2, carbs: 1, fat: 6.1 },
  { name: "Azeite de oliva", portion_g: 8, portion_label: "1 colher de sopa (≈ 8 ml)", kcal: 71, protein: 0, carbs: 0, fat: 8 },
  { name: "Salada de alface e tomate", portion_g: 100, portion_label: "1 prato de sobremesa", kcal: 13, protein: 1.2, carbs: 2.4, fat: 0.2 },
];

export const HEALTH_DISCLAIMER =
  "Estimativas educativas (fórmula de Mifflin-St Jeor e referências gerais). Não substituem orientação de nutricionista, médico ou educador físico.";
