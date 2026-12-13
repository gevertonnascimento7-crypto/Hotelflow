/** Lições de inglês e espanhol (conteúdo próprio, foco em situações do dia a dia e de hotelaria). */

export type Exercise =
  | { type: "choice"; prompt: string; options: string[]; answer: number; explanation?: string }
  | { type: "translate"; prompt: string; accepted: string[]; explanation?: string }
  | { type: "listen"; text: string; accepted?: string[] }
  | { type: "speak"; text: string; meaning: string };

export interface Lesson {
  key: string;
  level: "A1" | "A2" | "B1";
  title: string;
  intro: string;
  vocab: { term: string; meaning: string }[];
  exercises: Exercise[];
}

export const LANG_NAME = { en: "Inglês", es: "Espanhol" } as const;

const EN: Lesson[] = [
  {
    key: "en-greetings",
    level: "A1",
    title: "Cumprimentos e apresentações",
    intro: "Use “Good morning” até o meio-dia, “Good afternoon” até ~18h e “Good evening” à noite. “Good night” é só para despedida. Para se apresentar: “I'm …” ou “My name is …”.",
    vocab: [
      { term: "Good morning", meaning: "Bom dia" },
      { term: "Good evening", meaning: "Boa noite (cumprimento)" },
      { term: "Nice to meet you", meaning: "Prazer em conhecer" },
      { term: "How are you?", meaning: "Como vai?" },
      { term: "I'm fine, thanks", meaning: "Estou bem, obrigado" },
      { term: "See you tomorrow", meaning: "Até amanhã" },
    ],
    exercises: [
      { type: "choice", prompt: "Às 20h, ao receber alguém, você diz:", options: ["Good night", "Good evening", "Good morning"], answer: 1, explanation: "“Good night” é usado para se despedir ou ao ir dormir." },
      { type: "translate", prompt: "Prazer em conhecer você.", accepted: ["Nice to meet you", "Nice to meet you too", "Pleased to meet you"] },
      { type: "choice", prompt: "Resposta natural para “How are you?”:", options: ["I'm 25 years old", "I'm fine, thanks. And you?", "Yes, I am"], answer: 1 },
      { type: "listen", text: "My name is Ana and I work at the front desk." },
      { type: "translate", prompt: "Meu nome é Carlos.", accepted: ["My name is Carlos", "I'm Carlos", "I am Carlos"] },
      { type: "speak", text: "Good afternoon. How can I help you?", meaning: "Boa tarde. Como posso ajudar?" },
    ],
  },
  {
    key: "en-numbers-time",
    level: "A1",
    title: "Números, horas e datas",
    intro: "Horas: “It's seven thirty” (7:30), “It's a quarter past nine” (9:15). Datas: “December 13th”. Quartos: diga os números separados — room 512 = “five one two” ou “five twelve”.",
    vocab: [
      { term: "What time is it?", meaning: "Que horas são?" },
      { term: "a quarter past", meaning: "e quinze" },
      { term: "half past", meaning: "e meia" },
      { term: "noon", meaning: "meio-dia" },
      { term: "midnight", meaning: "meia-noite" },
      { term: "the day after tomorrow", meaning: "depois de amanhã" },
    ],
    exercises: [
      { type: "choice", prompt: "“It's half past six” é:", options: ["6:30", "6:15", "5:30"], answer: 0 },
      { type: "choice", prompt: "Check-out ao meio-dia:", options: ["Check-out is at midnight", "Check-out is at noon", "Check-out is at night"], answer: 1 },
      { type: "translate", prompt: "Que horas são?", accepted: ["What time is it", "What's the time"] },
      { type: "listen", text: "Breakfast is from six thirty to ten." },
      { type: "translate", prompt: "O café da manhã é às sete.", accepted: ["Breakfast is at seven", "Breakfast is at 7", "The breakfast is at seven"] },
      { type: "speak", text: "Your room number is five one two.", meaning: "O número do seu quarto é 512." },
    ],
  },
  {
    key: "en-checkin",
    level: "A2",
    title: "Check-in no hotel",
    intro: "Perguntas educadas usam “May I…?” e “Could you…?”. Ex.: “May I see your passport, please?”. Para indicar direção: “on your left/right”, “at the end of the corridor”.",
    vocab: [
      { term: "reservation / booking", meaning: "reserva" },
      { term: "passport", meaning: "passaporte" },
      { term: "key card", meaning: "cartão-chave" },
      { term: "elevator / lift", meaning: "elevador" },
      { term: "floor", meaning: "andar" },
      { term: "fill out this form", meaning: "preencha esta ficha" },
    ],
    exercises: [
      { type: "choice", prompt: "Forma mais educada:", options: ["Give me your passport.", "May I see your passport, please?", "Passport now."], answer: 1 },
      { type: "translate", prompt: "Você tem uma reserva?", accepted: ["Do you have a reservation", "Do you have a booking", "Have you got a reservation"] },
      { type: "choice", prompt: "“Your room is on the third floor” significa:", options: ["Seu quarto tem três camas", "Seu quarto fica no terceiro andar", "Seu quarto é o 3"], answer: 1 },
      { type: "listen", text: "Here is your key card. The elevators are on your right." },
      { type: "translate", prompt: "Por favor, assine aqui.", accepted: ["Please sign here", "Sign here please", "Could you sign here please", "Could you please sign here"] },
      { type: "speak", text: "Welcome! May I have your name, please?", meaning: "Bem-vindo! Poderia me dizer seu nome?" },
    ],
  },
  {
    key: "en-requests",
    level: "A2",
    title: "Pedidos e ofertas de ajuda",
    intro: "Para oferecer: “Would you like…?”, “Shall I…?”. Para pedir: “Could you…?”. Para confirmar: “Certainly”, “Of course”, “Right away”.",
    vocab: [
      { term: "Would you like…?", meaning: "Gostaria de…?" },
      { term: "Certainly", meaning: "Certamente / claro" },
      { term: "towel", meaning: "toalha" },
      { term: "pillow", meaning: "travesseiro" },
      { term: "wake-up call", meaning: "serviço de despertador" },
      { term: "right away", meaning: "imediatamente" },
    ],
    exercises: [
      { type: "choice", prompt: "Hóspede pede mais toalhas. Você responde:", options: ["Certainly, I'll send them right away.", "No towels.", "Why?"], answer: 0 },
      { type: "translate", prompt: "Gostaria de um café?", accepted: ["Would you like a coffee", "Would you like some coffee", "Would you like coffee"] },
      { type: "choice", prompt: "“wake-up call” é:", options: ["Ligação de reclamação", "Serviço de despertador", "Chamada de emergência"], answer: 1 },
      { type: "listen", text: "Could you bring me an extra pillow, please?" },
      { type: "translate", prompt: "Posso ajudar com sua bagagem?", accepted: ["Can I help you with your luggage", "May I help you with your luggage", "Shall I help you with your luggage", "Can I help with your luggage", "May I help with your luggage"] },
      { type: "speak", text: "Of course. I'll take care of it right away.", meaning: "Claro. Vou resolver isso imediatamente." },
    ],
  },
  {
    key: "en-problems",
    level: "B1",
    title: "Reclamações e soluções",
    intro: "Estrutura: ouvir → desculpar-se (“I'm very sorry about that”) → resolver (“Let me…”) → confirmar (“Is there anything else I can do?”). Evite culpar outros setores na frente do hóspede.",
    vocab: [
      { term: "I'm sorry for the inconvenience", meaning: "Desculpe pelo transtorno" },
      { term: "air conditioning", meaning: "ar-condicionado" },
      { term: "noisy", meaning: "barulhento" },
      { term: "to fix", meaning: "consertar" },
      { term: "maintenance", meaning: "manutenção" },
      { term: "to move (rooms)", meaning: "trocar (de quarto)" },
    ],
    exercises: [
      { type: "choice", prompt: "Primeira frase diante de uma reclamação:", options: ["That's not my fault.", "I'm very sorry about that. Let me help you.", "Call tomorrow."], answer: 1 },
      { type: "translate", prompt: "O ar-condicionado não está funcionando.", accepted: ["The air conditioning is not working", "The air conditioning isn't working", "The AC is not working", "The AC isn't working", "The air conditioner is not working", "The air conditioner isn't working"] },
      { type: "listen", text: "I'll send someone from maintenance to fix it right away." },
      { type: "translate", prompt: "Posso trocar você de quarto.", accepted: ["I can move you to another room", "I can change your room", "I can move you to a different room"] },
      { type: "choice", prompt: "“noisy” significa:", options: ["Sujo", "Barulhento", "Pequeno"], answer: 1 },
      { type: "speak", text: "Is there anything else I can do for you?", meaning: "Há mais algo que eu possa fazer por você?" },
    ],
  },
  {
    key: "en-directions",
    level: "B1",
    title: "Indicações e recomendações",
    intro: "Direções: “go straight”, “turn left”, “it's next to…”, “across from…”. Recomendações: “I'd recommend…”, “You might like…”. Distância: “It's a ten-minute walk”.",
    vocab: [
      { term: "go straight ahead", meaning: "siga em frente" },
      { term: "turn left / right", meaning: "vire à esquerda / direita" },
      { term: "across from", meaning: "em frente a" },
      { term: "next to", meaning: "ao lado de" },
      { term: "a ten-minute walk", meaning: "dez minutos a pé" },
      { term: "I'd recommend", meaning: "eu recomendaria" },
    ],
    exercises: [
      { type: "choice", prompt: "“The pharmacy is across from the bank” significa que a farmácia fica:", options: ["Ao lado do banco", "Em frente ao banco", "Dentro do banco"], answer: 1 },
      { type: "translate", prompt: "Vire à direita no semáforo.", accepted: ["Turn right at the traffic light", "Turn right at the traffic lights", "Turn right at the lights"] },
      { type: "listen", text: "The beach is a ten-minute walk from the hotel." },
      { type: "translate", prompt: "Eu recomendaria o restaurante do hotel.", accepted: ["I would recommend the hotel restaurant", "I'd recommend the hotel restaurant", "I would recommend the hotel's restaurant", "I'd recommend the hotel's restaurant"] },
      { type: "choice", prompt: "“Go straight ahead” é:", options: ["Volte", "Siga em frente", "Pare aqui"], answer: 1 },
      { type: "speak", text: "Go straight ahead and turn left at the corner.", meaning: "Siga em frente e vire à esquerda na esquina." },
    ],
  },
];

const ES: Lesson[] = [
  {
    key: "es-saludos",
    level: "A1",
    title: "Cumprimentos e apresentações",
    intro: "“Buenos días” (manhã), “Buenas tardes” (tarde) e “Buenas noches” (noite, para chegar ou sair). Em atendimento use “usted” (formal): “¿En qué puedo ayudarle?”.",
    vocab: [
      { term: "Buenos días", meaning: "Bom dia" },
      { term: "Mucho gusto", meaning: "Muito prazer" },
      { term: "¿Cómo está usted?", meaning: "Como vai o senhor?" },
      { term: "Bienvenido / Bienvenida", meaning: "Bem-vindo / Bem-vinda" },
      { term: "Hasta mañana", meaning: "Até amanhã" },
      { term: "Me llamo…", meaning: "Eu me chamo…" },
    ],
    exercises: [
      { type: "choice", prompt: "Forma formal de “Como posso ajudar?”:", options: ["¿Qué quieres?", "¿En qué puedo ayudarle?", "¿Qué pasa?"], answer: 1 },
      { type: "translate", prompt: "Muito prazer.", accepted: ["Mucho gusto", "Encantado", "Encantada"] },
      { type: "listen", text: "Buenas noches, bienvenido al hotel." },
      { type: "translate", prompt: "Eu me chamo Ana.", accepted: ["Me llamo Ana", "Mi nombre es Ana", "Soy Ana"] },
      { type: "choice", prompt: "“Hasta mañana” significa:", options: ["Até amanhã", "Até logo mais", "Bom dia"], answer: 0 },
      { type: "speak", text: "Buenas tardes. ¿En qué puedo ayudarle?", meaning: "Boa tarde. Em que posso ajudar?" },
    ],
  },
  {
    key: "es-falsos-amigos",
    level: "A1",
    title: "Falsos cognatos importantes",
    intro: "Algumas palavras parecem português mas mudam de sentido: “exquisito” = delicioso; “embarazada” = grávida; “oficina” = escritório; “propina” = gorjeta; “rato” = momento.",
    vocab: [
      { term: "oficina", meaning: "escritório" },
      { term: "propina", meaning: "gorjeta" },
      { term: "exquisito", meaning: "delicioso" },
      { term: "polvo", meaning: "pó, poeira" },
      { term: "pulpo", meaning: "polvo (animal)" },
      { term: "un rato", meaning: "um momento" },
    ],
    exercises: [
      { type: "choice", prompt: "“¿La propina está incluida?” pergunta sobre:", options: ["Suborno", "Gorjeta", "Imposto"], answer: 1 },
      { type: "choice", prompt: "“La comida está exquisita” significa:", options: ["A comida está estranha", "A comida está deliciosa", "A comida está fria"], answer: 1 },
      { type: "translate", prompt: "escritório", accepted: ["oficina", "la oficina"] },
      { type: "listen", text: "Espere un rato, por favor." },
      { type: "choice", prompt: "O animal “polvo” em espanhol é:", options: ["polvo", "pulpo", "pollo"], answer: 1 },
      { type: "speak", text: "La propina no está incluida.", meaning: "A gorjeta não está incluída." },
    ],
  },
  {
    key: "es-checkin",
    level: "A2",
    title: "Check-in en el hotel",
    intro: "Use “¿Me permite…?” para pedir documentos. Andar = “piso”; quarto = “habitación”; elevador = “ascensor”. Frase útil: “Su habitación está lista”.",
    vocab: [
      { term: "la reserva", meaning: "a reserva" },
      { term: "la habitación", meaning: "o quarto" },
      { term: "el ascensor", meaning: "o elevador" },
      { term: "el piso", meaning: "o andar" },
      { term: "la llave", meaning: "a chave" },
      { term: "firmar", meaning: "assinar" },
    ],
    exercises: [
      { type: "translate", prompt: "Você tem reserva?", accepted: ["¿Tiene reserva?", "Tiene reserva", "¿Tiene usted reserva?", "¿Tiene una reserva?", "Tiene una reserva"] },
      { type: "choice", prompt: "“Su habitación está en el tercer piso”:", options: ["Seu quarto tem três camas", "Seu quarto fica no terceiro andar", "Seu quarto é o 3"], answer: 1 },
      { type: "listen", text: "Aquí tiene la llave. El ascensor está a la derecha." },
      { type: "translate", prompt: "Por favor, assine aqui.", accepted: ["Por favor, firme aquí", "Firme aquí, por favor", "Firme aquí por favor", "Por favor firme aquí"] },
      { type: "choice", prompt: "“ascensor” é:", options: ["Escada", "Elevador", "Corredor"], answer: 1 },
      { type: "speak", text: "¿Me permite su pasaporte, por favor?", meaning: "O senhor me permite o passaporte, por favor?" },
    ],
  },
  {
    key: "es-pedidos",
    level: "A2",
    title: "Pedidos y servicios",
    intro: "Oferecer: “¿Desea…?”, “¿Le gustaría…?”. Confirmar: “Enseguida” (já), “Con mucho gusto”. Itens: toalla, almohada, manta.",
    vocab: [
      { term: "¿Desea algo más?", meaning: "Deseja algo mais?" },
      { term: "enseguida", meaning: "imediatamente" },
      { term: "la toalla", meaning: "a toalha" },
      { term: "la almohada", meaning: "o travesseiro" },
      { term: "la manta", meaning: "o cobertor" },
      { term: "con mucho gusto", meaning: "com muito prazer" },
    ],
    exercises: [
      { type: "translate", prompt: "Deseja algo mais?", accepted: ["¿Desea algo más?", "Desea algo más", "¿Desea algo mas?"] },
      { type: "choice", prompt: "“almohada” é:", options: ["Toalha", "Travesseiro", "Lençol"], answer: 1 },
      { type: "listen", text: "Le envío las toallas enseguida." },
      { type: "translate", prompt: "Com muito prazer.", accepted: ["Con mucho gusto", "Con gusto"] },
      { type: "choice", prompt: "Hóspede pede cobertor. Você diz:", options: ["Enseguida le traigo una manta.", "No hay.", "¿Por qué?"], answer: 0 },
      { type: "speak", text: "¿Le gustaría reservar una mesa para la cena?", meaning: "Gostaria de reservar uma mesa para o jantar?" },
    ],
  },
  {
    key: "es-problemas",
    level: "B1",
    title: "Quejas y soluciones",
    intro: "Desculpas: “Lamento mucho las molestias” (lamento o transtorno). Soluções: “Voy a enviar a alguien de mantenimiento”, “Puedo cambiarle de habitación”.",
    vocab: [
      { term: "las molestias", meaning: "o transtorno, o incômodo" },
      { term: "el aire acondicionado", meaning: "o ar-condicionado" },
      { term: "ruidoso", meaning: "barulhento" },
      { term: "arreglar", meaning: "consertar" },
      { term: "mantenimiento", meaning: "manutenção" },
      { term: "cambiar de habitación", meaning: "trocar de quarto" },
    ],
    exercises: [
      { type: "choice", prompt: "Melhor primeira resposta a uma queixa:", options: ["No es mi culpa.", "Lamento mucho las molestias. Lo soluciono ahora.", "Vuelva mañana."], answer: 1 },
      { type: "translate", prompt: "O ar-condicionado não funciona.", accepted: ["El aire acondicionado no funciona", "El aire no funciona"] },
      { type: "listen", text: "Voy a enviar a alguien de mantenimiento." },
      { type: "translate", prompt: "Posso trocar o senhor de quarto.", accepted: ["Puedo cambiarle de habitación", "Le puedo cambiar de habitación", "Puedo cambiarlo de habitación"] },
      { type: "choice", prompt: "“ruidoso” significa:", options: ["Sujo", "Barulhento", "Escuro"], answer: 1 },
      { type: "speak", text: "¿Hay algo más que pueda hacer por usted?", meaning: "Há mais algo que eu possa fazer pelo senhor?" },
    ],
  },
  {
    key: "es-direcciones",
    level: "B1",
    title: "Direcciones y recomendaciones",
    intro: "“Siga recto” (siga em frente), “gire a la izquierda/derecha”, “al lado de”, “enfrente de”. Recomendar: “Le recomiendo…”. Distância: “está a diez minutos a pie”.",
    vocab: [
      { term: "siga recto", meaning: "siga em frente" },
      { term: "gire a la izquierda", meaning: "vire à esquerda" },
      { term: "enfrente de", meaning: "em frente a" },
      { term: "al lado de", meaning: "ao lado de" },
      { term: "a pie", meaning: "a pé" },
      { term: "le recomiendo", meaning: "eu lhe recomendo" },
    ],
    exercises: [
      { type: "choice", prompt: "“La farmacia está enfrente del banco”:", options: ["Ao lado do banco", "Em frente ao banco", "Atrás do banco"], answer: 1 },
      { type: "translate", prompt: "Siga em frente e vire à direita.", accepted: ["Siga recto y gire a la derecha", "Siga derecho y gire a la derecha", "Siga todo recto y gire a la derecha"] },
      { type: "listen", text: "La playa está a diez minutos a pie." },
      { type: "translate", prompt: "Eu recomendo o restaurante do hotel.", accepted: ["Le recomiendo el restaurante del hotel", "Recomiendo el restaurante del hotel", "Te recomiendo el restaurante del hotel"] },
      { type: "choice", prompt: "“a pie” é:", options: ["De carro", "A pé", "De ônibus"], answer: 1 },
      { type: "speak", text: "Siga recto y gire a la izquierda en la esquina.", meaning: "Siga em frente e vire à esquerda na esquina." },
    ],
  },
];

export const LESSONS: Record<"en" | "es", Lesson[]> = { en: EN, es: ES };
