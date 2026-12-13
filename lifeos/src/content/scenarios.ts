/** Simulações de atendimento em hotel: o "hóspede" fala, você responde (voz ou texto). */

export interface ScenarioTurn {
  guest: string;
  guestPt: string;
  /** Respostas-modelo; a sua é comparada por similaridade. */
  models: string[];
  hint: string;
}
export interface Scenario {
  key: string;
  language: "en" | "es";
  title: string;
  turns: ScenarioTurn[];
}

export const SCENARIOS: Scenario[] = [
  {
    key: "en-checkin",
    language: "en",
    title: "Check-in com reserva",
    turns: [
      { guest: "Hi, I have a reservation for tonight.", guestPt: "Oi, tenho uma reserva para hoje.", models: ["Welcome! May I have your name, please?", "Good evening, welcome! Could I have your name, please?"], hint: "Dê boas-vindas e peça o nome." },
      { guest: "It's under Smith. John Smith.", guestPt: "Está no nome Smith. John Smith.", models: ["Thank you, Mr. Smith. May I see your passport, please?", "Thank you. Could I see your ID, please?"], hint: "Agradeça e peça um documento." },
      { guest: "Sure, here you are. What time is breakfast?", guestPt: "Claro, aqui está. Que horas é o café?", models: ["Breakfast is served from six thirty to ten in the restaurant.", "Breakfast is from six thirty to ten."], hint: "Informe o horário do café." },
      { guest: "Great. And the Wi-Fi password?", guestPt: "Ótimo. E a senha do Wi-Fi?", models: ["The Wi-Fi password is on your key card holder.", "It's written on your key card holder."], hint: "Diga onde está a senha." },
    ],
  },
  {
    key: "en-complaint",
    language: "en",
    title: "Reclamação de barulho",
    turns: [
      { guest: "Excuse me, my room is very noisy. I can't sleep.", guestPt: "Com licença, meu quarto está muito barulhento. Não consigo dormir.", models: ["I'm very sorry about that. Let me see what I can do.", "I'm so sorry for the inconvenience. Let me help you."], hint: "Desculpe-se e ofereça ajuda." },
      { guest: "Can I change rooms?", guestPt: "Posso trocar de quarto?", models: ["Of course. I can move you to a quieter room on the fifth floor.", "Certainly, I have a quieter room available for you."], hint: "Ofereça um quarto mais silencioso." },
      { guest: "Thank you. Do I need to pack everything now?", guestPt: "Obrigado. Preciso arrumar tudo agora?", models: ["Don't worry, a bellboy can help you with your luggage.", "No problem, someone from our team will help you with your bags."], hint: "Ofereça ajuda com a bagagem." },
    ],
  },
  {
    key: "en-phone",
    language: "en",
    title: "Ligação para a recepção",
    turns: [
      { guest: "Hello, is this the front desk?", guestPt: "Alô, é da recepção?", models: ["Yes, front desk, good evening. How may I help you?", "Yes, this is the front desk. How can I help you?"], hint: "Confirme e ofereça ajuda." },
      { guest: "I'd like a wake-up call at six tomorrow.", guestPt: "Gostaria de ser acordado às seis amanhã.", models: ["Certainly. A wake-up call at six a.m. tomorrow. May I have your room number?", "Of course. What is your room number, please?"], hint: "Confirme e peça o número do quarto." },
      { guest: "Room four oh two.", guestPt: "Quarto 402.", models: ["Thank you. Your wake-up call is scheduled for six a.m. Have a good night.", "Done. We'll call you at six. Good night."], hint: "Confirme o agendamento e despeça-se." },
    ],
  },
  {
    key: "es-checkin",
    language: "es",
    title: "Check-in con reserva",
    turns: [
      { guest: "Hola, tengo una reserva para esta noche.", guestPt: "Oi, tenho uma reserva para hoje.", models: ["¡Bienvenido! ¿A nombre de quién está la reserva?", "Buenas noches, bienvenido. ¿Me dice su nombre, por favor?"], hint: "Dê boas-vindas e peça o nome." },
      { guest: "A nombre de María López.", guestPt: "No nome de María López.", models: ["Gracias, señora López. ¿Me permite su documento, por favor?", "Gracias. ¿Me permite su pasaporte, por favor?"], hint: "Agradeça e peça um documento." },
      { guest: "Claro. ¿A qué hora es el desayuno?", guestPt: "Claro. A que horas é o café?", models: ["El desayuno se sirve de seis y media a diez en el restaurante.", "El desayuno es de seis y media a diez."], hint: "Informe o horário do café." },
    ],
  },
  {
    key: "es-queja",
    language: "es",
    title: "Queja: aire acondicionado",
    turns: [
      { guest: "Disculpe, el aire acondicionado de mi habitación no funciona.", guestPt: "Com licença, o ar-condicionado do meu quarto não funciona.", models: ["Lamento mucho las molestias. Enseguida envío a alguien de mantenimiento.", "Disculpe las molestias. Voy a enviar a mantenimiento ahora mismo."], hint: "Desculpe-se e acione a manutenção." },
      { guest: "¿Cuánto tiempo van a tardar?", guestPt: "Quanto tempo vão demorar?", models: ["Unos quince minutos. Si prefiere, puedo cambiarle de habitación.", "Aproximadamente quince minutos, o puedo ofrecerle otra habitación."], hint: "Dê uma estimativa e uma alternativa." },
    ],
  },
];
