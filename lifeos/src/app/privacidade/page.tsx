import Link from "next/link";

export const metadata = { title: "Política de privacidade" };

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-2xl space-y-4 px-6 py-10 text-sm leading-relaxed">
      <Link href="/" className="text-muted underline">← Voltar</Link>
      <h1 className="text-2xl font-semibold">Política de privacidade do LifeOS</h1>
      <p className="text-muted">Versão 1.0 — dezembro de 2026. Aplicável a esta instalação pessoal do LifeOS, em linha com a Lei Geral de Proteção de Dados (Lei 13.709/2018).</p>
      <h2 className="text-lg font-semibold">1. Quem trata os dados</h2>
      <p>O controlador é a pessoa dona desta instalação (quem publicou o LifeOS). Os dados ficam no banco Supabase configurado por ela e o site é servido pela Vercel. Não há venda, compartilhamento comercial nem publicidade.</p>
      <h2 className="text-lg font-semibold">2. Quais dados</h2>
      <p>Somente o que você mesmo registra: dados de conta (e-mail e senha criptografada pelo Supabase Auth), finanças, tarefas, agenda, hábitos, metas, carreira, saúde, estudos, projetos, anotações e arquivos. O LifeOS nunca pede senhas bancárias, credenciais de banco ou dados de cartão. Dados de saúde são sensíveis (art. 11 da LGPD) e só são registrados por sua iniciativa.</p>
      <h2 className="text-lg font-semibold">3. Finalidade e base legal</h2>
      <p>Organizar sua vida pessoal a seu pedido (execução do serviço e consentimento). Os dados não são usados para nenhuma outra finalidade.</p>
      <h2 className="text-lg font-semibold">4. Segurança</h2>
      <p>Cada conta só acessa os próprios registros (Row Level Security no banco). Arquivos e fotos ficam em armazenamento privado, acessados por links temporários. Conexões usam HTTPS. Chaves administrativas ficam apenas no servidor.</p>
      <h2 className="text-lg font-semibold">5. Serviços externos opcionais</h2>
      <p>O Life Assistant funciona localmente, sem enviar dados para fora. Se você ativar a integração opcional com um provedor de inteligência artificial, somente o resumo dos módulos que você autorizar é enviado, a cada pergunta, e isso é indicado na tela. Notificações push passam pelo serviço de push do navegador com textos curtos.</p>
      <h2 className="text-lg font-semibold">6. Armazenamento no aparelho</h2>
      <p>Para funcionar offline, parte dos dados pode ficar em cache no seu aparelho (IndexedDB). Você pode desativar isso em Ajustes → Privacidade, e tudo é apagado ao sair da conta.</p>
      <h2 className="text-lg font-semibold">7. Seus direitos</h2>
      <p>Em Ajustes você pode exportar todos os seus dados (JSON/CSV), corrigir qualquer registro e excluir definitivamente a conta e todos os dados, inclusive arquivos.</p>
      <h2 className="text-lg font-semibold">8. Retenção</h2>
      <p>Os dados ficam guardados enquanto a conta existir. Notificações antigas são apagadas após 90 dias. A exclusão da conta remove os registros do banco imediatamente; cópias de segurança do provedor seguem a política do Supabase.</p>
      <h2 className="text-lg font-semibold">9. Contato</h2>
      <p>Dúvidas sobre seus dados devem ser enviadas à pessoa dona desta instalação.</p>
    </main>
  );
}
