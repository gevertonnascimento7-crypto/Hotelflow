/**
 * Frases úteis de hotelaria em português, inglês e espanhol. Situações genéricas de atendimento,
 * sem dados reais de hóspedes ou de empresas.
 */

export interface Phrase {
  pt: string;
  en: string;
  es: string;
}
export interface PhraseGroup {
  key: string;
  title: string;
  phrases: Phrase[];
}

export const HOSPITALITY: PhraseGroup[] = [
  {
    key: "greeting",
    title: "Recepção e boas-vindas",
    phrases: [
      { pt: "Bom dia! Bem-vindo ao hotel. Como posso ajudar?", en: "Good morning! Welcome to the hotel. How may I help you?", es: "¡Buenos días! Bienvenido al hotel. ¿En qué puedo ayudarle?" },
      { pt: "O senhor tem reserva conosco?", en: "Do you have a reservation with us?", es: "¿Tiene usted una reserva con nosotros?" },
      { pt: "Em nome de quem está a reserva?", en: "Under what name is the reservation?", es: "¿A nombre de quién está la reserva?" },
      { pt: "Um momento, por favor, vou verificar.", en: "One moment, please. Let me check.", es: "Un momento, por favor. Voy a verificar." },
    ],
  },
  {
    key: "checkin",
    title: "Check-in",
    phrases: [
      { pt: "Posso ver um documento com foto, por favor?", en: "May I see a photo ID, please?", es: "¿Me permite un documento con foto, por favor?" },
      { pt: "Por favor, preencha e assine esta ficha.", en: "Please fill out and sign this form.", es: "Por favor, complete y firme esta ficha." },
      { pt: "Seu quarto fica no quinto andar. Os elevadores ficam à direita.", en: "Your room is on the fifth floor. The elevators are on your right.", es: "Su habitación está en el quinto piso. Los ascensores están a la derecha." },
      { pt: "O café da manhã é servido das 6h às 10h no restaurante.", en: "Breakfast is served from 6 to 10 a.m. in the restaurant.", es: "El desayuno se sirve de 6 a 10 de la mañana en el restaurante." },
      { pt: "A senha do Wi-Fi está no seu cartão.", en: "The Wi-Fi password is on your key card holder.", es: "La contraseña del wifi está en su tarjeta." },
      { pt: "O check-out é até o meio-dia.", en: "Check-out time is at noon.", es: "La hora de salida es a mediodía." },
    ],
  },
  {
    key: "checkout",
    title: "Check-out e pagamento",
    phrases: [
      { pt: "Como foi sua estadia?", en: "How was your stay?", es: "¿Qué tal su estancia?" },
      { pt: "Consumiu algo do frigobar?", en: "Did you have anything from the minibar?", es: "¿Consumió algo del minibar?" },
      { pt: "Como deseja pagar: cartão ou dinheiro?", en: "How would you like to pay, by card or in cash?", es: "¿Cómo desea pagar, con tarjeta o en efectivo?" },
      { pt: "Aqui está sua nota. Deseja que eu envie por e-mail?", en: "Here is your bill. Would you like me to email it to you?", es: "Aquí tiene su factura. ¿Desea que se la envíe por correo?" },
      { pt: "Posso guardar sua bagagem até o horário do voo.", en: "I can store your luggage until your flight.", es: "Puedo guardar su equipaje hasta la hora de su vuelo." },
    ],
  },
  {
    key: "complaints",
    title: "Reclamações e problemas",
    phrases: [
      { pt: "Sinto muito pelo inconveniente. Vou resolver isso agora.", en: "I'm very sorry for the inconvenience. I'll take care of it right away.", es: "Lamento mucho las molestias. Lo resuelvo ahora mismo." },
      { pt: "Vou enviar alguém da manutenção ao seu quarto.", en: "I'll send someone from maintenance to your room.", es: "Enviaré a alguien de mantenimiento a su habitación." },
      { pt: "Posso oferecer a troca de quarto, se preferir.", en: "I can offer you a room change, if you prefer.", es: "Puedo ofrecerle un cambio de habitación, si lo prefiere." },
      { pt: "Obrigado por nos avisar. Vamos registrar para melhorar.", en: "Thank you for letting us know. We'll make a note to improve.", es: "Gracias por avisarnos. Lo registraremos para mejorar." },
    ],
  },
  {
    key: "phone",
    title: "Telefone",
    phrases: [
      { pt: "Recepção, boa noite. Em que posso ajudar?", en: "Front desk, good evening. How can I help you?", es: "Recepción, buenas noches. ¿En qué puedo ayudarle?" },
      { pt: "Poderia repetir mais devagar, por favor?", en: "Could you repeat that more slowly, please?", es: "¿Podría repetirlo más despacio, por favor?" },
      { pt: "Por questões de privacidade, não posso informar dados de hóspedes.", en: "For privacy reasons, I can't share guest information.", es: "Por motivos de privacidad, no puedo dar información de los huéspedes." },
      { pt: "Deseja deixar um recado?", en: "Would you like to leave a message?", es: "¿Desea dejar un mensaje?" },
    ],
  },
  {
    key: "concierge",
    title: "Informações e passeios",
    phrases: [
      { pt: "Posso chamar um táxi para o senhor.", en: "I can call a taxi for you.", es: "Puedo pedirle un taxi." },
      { pt: "A praia fica a dez minutos a pé.", en: "The beach is a ten-minute walk from here.", es: "La playa está a diez minutos a pie." },
      { pt: "Recomendo reservar o passeio com um dia de antecedência.", en: "I recommend booking the tour one day in advance.", es: "Le recomiendo reservar la excursión con un día de anticipación." },
      { pt: "Aqui está um mapa da região.", en: "Here is a map of the area.", es: "Aquí tiene un mapa de la zona." },
    ],
  },
  {
    key: "restaurant",
    title: "Restaurante e serviço de quarto",
    phrases: [
      { pt: "Mesa para quantas pessoas?", en: "Table for how many people?", es: "¿Mesa para cuántas personas?" },
      { pt: "O senhor tem alguma alergia ou restrição alimentar?", en: "Do you have any allergies or dietary restrictions?", es: "¿Tiene alguna alergia o restricción alimentaria?" },
      { pt: "O serviço de quarto funciona 24 horas.", en: "Room service is available 24 hours a day.", es: "El servicio a la habitación funciona las 24 horas." },
      { pt: "Deseja que eu coloque na conta do quarto?", en: "Would you like me to charge it to your room?", es: "¿Desea que lo cargue a su habitación?" },
    ],
  },
];
