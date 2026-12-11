import React from "react";
import { CONTACT_EMAIL, SITE_NAME, SITE_URL } from "./routes";

const UPDATED = "21 de novembro de 2026";

function Shell({ title, children, isDarkMode }: { title: string; children: React.ReactNode; isDarkMode: boolean }) {
  return (
    <article className={`mc-enter max-w-3xl mx-auto rounded-3xl border p-6 md:p-10 ${isDarkMode ? "bg-stone-900 border-stone-800 text-stone-200" : "bg-white border-nature-border text-nature-text"}`}>
      <h1 className={`font-serif text-3xl md:text-4xl font-bold mb-2 ${isDarkMode ? "text-stone-100" : "text-nature-heading"}`}>{title}</h1>
      <p className="text-xs uppercase tracking-widest font-bold text-amber-700 mb-8">Atualizado em {UPDATED}</p>
      <div className="mc-legal space-y-5 text-sm leading-relaxed">{children}</div>
    </article>
  );
}

const Mail = () => <a className="font-semibold text-nature-primary underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>;

export function PrivacyPage({ isDarkMode }: { isDarkMode: boolean }) {
  return (
    <Shell title="Política de Privacidade" isDarkMode={isDarkMode}>
      <p>Esta política explica como o <strong>{SITE_NAME}</strong> ({SITE_URL} e aplicativo Android) trata seus dados pessoais, de acordo com a Lei Geral de Proteção de Dados (Lei nº 13.709/2018 — LGPD). Contato do responsável pelos dados: <Mail />.</p>
      <h2>1. Dados que coletamos</h2>
      <ul>
        <li><strong>Cadastro:</strong> nome, e-mail e identificador da conta (login pelo Firebase Authentication, do Google).</li>
        <li><strong>Uso do serviço:</strong> plano, saldo de créditos, histórico de compras e as mensagens que você envia ao Irmão Teófilo.</li>
        <li><strong>Pagamentos e doações:</strong> processados pelo Mercado Pago. Não recebemos nem guardamos dados do seu cartão; recebemos apenas a confirmação do pagamento (valor, status e identificador).</li>
        <li><strong>Dados técnicos:</strong> endereço IP, tipo de navegador e registros de acesso, usados para segurança e prevenção de abusos.</li>
        <li><strong>Cookies e armazenamento local:</strong> veja a <a className="underline" href="/cookies">Política de Cookies</a>.</li>
      </ul>
      <h2>2. Para que usamos</h2>
      <ul>
        <li>Criar e manter sua conta, controlar créditos e liberar os planos comprados (execução de contrato).</li>
        <li>Responder às suas perguntas com inteligência artificial (execução de contrato).</li>
        <li>Prevenir fraudes, abusos e ataques (legítimo interesse e segurança).</li>
        <li>Exibir anúncios do Google AdSense (consentimento, quando aplicável — veja a Política de Cookies).</li>
        <li>Cumprir obrigações legais e fiscais.</li>
      </ul>
      <h2>3. Com quem compartilhamos</h2>
      <ul>
        <li><strong>Google</strong> (Firebase, Gemini e AdSense): hospedagem do banco de dados, login, processamento das respostas de IA e anúncios. As mensagens enviadas ao Irmão Teófilo são processadas pelo Google Gemini para gerar a resposta, que pode consultar a Busca do Google.</li>
        <li><strong>Mercado Pago</strong>: processamento de pagamentos e doações.</li>
        <li><strong>Vercel</strong>: hospedagem do site.</li>
        <li>Autoridades públicas, somente quando exigido por lei.</li>
      </ul>
      <p>Esses serviços podem armazenar dados fora do Brasil, com as garantias previstas na LGPD. Não vendemos seus dados.</p>
      <h2>4. Por quanto tempo guardamos</h2>
      <p>Enquanto sua conta estiver ativa. Registros de pagamento são mantidos pelo prazo exigido pela legislação fiscal. Registros de acesso, pelo prazo do Marco Civil da Internet (6 meses).</p>
      <h2>5. Seus direitos</h2>
      <p>Você pode pedir a qualquer momento: confirmação e acesso aos seus dados, correção, exclusão da conta e dos dados, portabilidade, informações sobre compartilhamento e revogação do consentimento. Envie o pedido para <Mail />. Respondemos em até 15 dias.</p>
      <p>Você também pode <strong>excluir sua conta sozinho</strong>, a qualquer momento, em <a className="underline" href="/perfil">Perfil</a> → “Excluir minha conta”, ou seguir os passos da página <a className="underline" href="/excluir-conta">Excluir conta</a> (inclusive sem o aplicativo). A exclusão apaga o perfil, o saldo de créditos e o histórico; as conversas com o Irmão Teófilo ficam guardadas apenas no seu próprio aparelho e podem ser apagadas no chat.</p>
      <h2>6. Segurança</h2>
      <p>Usamos conexão criptografada (HTTPS), controle de acesso por login, limites contra abusos e validação de pagamentos diretamente no Mercado Pago. Nenhum sistema é 100% invulnerável; se houver incidente relevante, avisaremos os afetados.</p>
      <h2>7. Crianças e adolescentes</h2>
      <p>O cadastro e as compras são destinados a maiores de 18 anos ou a menores com autorização e acompanhamento dos pais ou responsáveis.</p>
      <h2>8. Alterações</h2>
      <p>Esta política pode ser atualizada. A data da última versão aparece no topo da página.</p>
    </Shell>
  );
}

export function TermsPage({ isDarkMode }: { isDarkMode: boolean }) {
  return (
    <Shell title="Termos de Uso" isDarkMode={isDarkMode}>
      <p>Ao usar o <strong>{SITE_NAME}</strong>, você concorda com estes termos. Dúvidas: <Mail />.</p>
      <h2>1. O serviço</h2>
      <p>O Manual Católico oferece liturgia diária, santo do dia, orações, estudos, artigos e o <strong>Irmão Teófilo</strong>, um assistente de inteligência artificial para dúvidas sobre a fé católica.</p>
      <h2>2. Sobre a inteligência artificial</h2>
      <ul>
        <li>O Irmão Teófilo é uma <strong>inteligência artificial</strong>, não um sacerdote, e pode cometer erros. As respostas não substituem a orientação de um padre, a direção espiritual, a confissão nem os sacramentos.</li>
        <li>As leituras da Liturgia Diária vêm da fonte oficial indicada na página; a reflexão que acompanha as leituras é gerada por IA.</li>
        <li>Para temas de saúde, direito ou finanças, procure um profissional.</li>
      </ul>
      <h2>3. Conta</h2>
      <p>Você é responsável pelo sigilo da sua senha e pelo uso da sua conta. Podemos suspender contas que violem estes termos, tentem fraudar créditos ou abusem do serviço.</p>
      <h2>4. Créditos e planos</h2>
      <ul>
        <li>Cada pergunta ao Irmão Teófilo consome créditos. Contas novas recebem créditos gratuitos de boas-vindas, uma única vez por pessoa.</li>
        <li>Planos pagos (Prata, Ouro e Diamante) adicionam créditos ao saldo após a confirmação do pagamento pelo Mercado Pago.</li>
        <li>Créditos são pessoais, não podem ser transferidos nem trocados por dinheiro.</li>
      </ul>
      <h2>5. Reembolso</h2>
      <p><strong>Os créditos não são reembolsáveis após o uso ou após 7 (sete) dias da compra.</strong> Nos primeiros 7 dias após a compra, você pode desistir e receber o valor de volta <strong>somente se nenhum crédito do plano tiver sido usado</strong>, conforme o direito de arrependimento do art. 49 do Código de Defesa do Consumidor. Para pedir, escreva para <Mail /> com o e-mail da conta e o número do pagamento.</p>
      <p>Doações são contribuições voluntárias, não geram créditos e não são reembolsáveis, salvo cobrança indevida.</p>
      <h2>6. Uso proibido</h2>
      <p>É proibido usar o serviço para ofender a fé ou as pessoas, publicar conteúdo ilegal, tentar invadir ou sobrecarregar o sistema, automatizar perguntas em massa ou revender o conteúdo.</p>
      <h2>7. Conteúdo</h2>
      <p>Os textos litúrgicos pertencem às respectivas fontes, citadas na página. O restante do conteúdo do site é do Manual Católico; você pode compartilhar links livremente.</p>
      <h2>8. Disponibilidade</h2>
      <p>Trabalhamos para manter o serviço sempre no ar, mas podem ocorrer interrupções por manutenção ou falha de terceiros (Google, Mercado Pago, Vercel, fontes de liturgia).</p>
      <h2>9. Alterações e foro</h2>
      <p>Estes termos podem mudar; a data da versão aparece no topo. Aplica-se a lei brasileira.</p>
    </Shell>
  );
}

export function CookiesPage({ isDarkMode, onOpenPreferences }: { isDarkMode: boolean; onOpenPreferences: () => void }) {
  return (
    <Shell title="Política de Cookies" isDarkMode={isDarkMode}>
      <p>Cookies são pequenos arquivos guardados no seu navegador. Usamos também o armazenamento local do navegador para lembrar suas preferências.</p>
      <h2>Essenciais (sempre ativos)</h2>
      <ul>
        <li><strong>Login (Firebase/Google):</strong> mantém você conectado.</li>
        <li><strong>Preferências:</strong> tema claro/escuro e sua escolha sobre cookies.</li>
        <li><strong>Segurança:</strong> proteção contra abusos.</li>
      </ul>
      <h2>Publicidade (Google AdSense)</h2>
      <p>O Google pode usar cookies para exibir anúncios e medir resultados. Se você <strong>aceitar</strong>, os anúncios podem ser personalizados; se <strong>recusar</strong>, pedimos ao Google que mostre apenas anúncios não personalizados. Saiba mais em <a className="underline" href="https://policies.google.com/technologies/ads?hl=pt-BR" target="_blank" rel="noopener noreferrer">policies.google.com/technologies/ads</a>.</p>
      <h2>Como mudar sua escolha</h2>
      <p>Você pode mudar sua decisão a qualquer momento:</p>
      <button type="button" onClick={onOpenPreferences} className="mc-glow px-5 py-2.5 rounded-xl bg-nature-primary text-white text-sm font-bold">Rever minha escolha de cookies</button>
      <p>Também é possível apagar os cookies pelas configurações do seu navegador.</p>
    </Shell>
  );
}

export function ContactPage({ isDarkMode }: { isDarkMode: boolean }) {
  return (
    <Shell title="Contato" isDarkMode={isDarkMode}>
      <p>Fale com a equipe do {SITE_NAME} para dúvidas, sugestões, pedidos sobre seus dados pessoais ou reembolso.</p>
      <p className="text-lg">E-mail: <Mail /></p>
      <p>Respondemos em até 3 dias úteis. Para pedidos sobre dados pessoais (LGPD), o prazo é de até 15 dias.</p>
    </Shell>
  );
}

export function NotFoundPage({ isDarkMode, onHome }: { isDarkMode: boolean; onHome: () => void }) {
  return (
    <div className={`mc-enter max-w-xl mx-auto text-center rounded-3xl border p-10 ${isDarkMode ? "bg-stone-900 border-stone-800 text-stone-200" : "bg-white border-nature-border"}`}>
      <div className="mc-halo mx-auto mb-6 h-16 w-16 rounded-full flex items-center justify-center text-3xl" aria-hidden="true">†</div>
      <h1 className="font-serif text-3xl font-bold mb-3">Página não encontrada</h1>
      <p className="text-sm opacity-80 mb-6">O endereço que você abriu não existe ou mudou de lugar.</p>
      <button type="button" onClick={onHome} className="mc-glow px-6 py-3 rounded-xl bg-nature-primary text-white text-sm font-bold">Voltar ao início</button>
    </div>
  );
}
