import "jsr:@supabase/functions-js/edge-runtime.d.ts";

// Lê a etiqueta de um equipamento (uma ou várias fotos) com a API da Anthropic.
// Só responde a quem está logado e na lista de acesso do estoque.
// Segredos: ANTHROPIC_API_KEY (obrigatório), ANTHROPIC_MODEL (opcional).

const PROMPT = "Você faz o cadastro de um estoque de equipamentos de TELECOMUNICAÇÕES (rádio micro-ondas, rede móvel, transmissão, fibra óptica, energia e infraestrutura de site). As imagens são fotos de UM mesmo equipamento ou material, às vezes de ângulos diferentes (frente, etiqueta, número de série). Combine o que aparece em todas. Leia etiquetas, plaquetas, logotipos e textos visíveis e identifique o item. Responda SOMENTE com um objeto JSON, sem texto antes ou depois, neste formato: {\"tipo\":\"\",\"marca\":\"\",\"modelo\":\"\",\"pn\":\"\",\"serie\":\"\",\"barras\":\"\",\"quantidade\":1,\"unidade\":\"un\",\"descricao\":\"\",\"confianca\":\"alta\"} Regras: \"tipo\" é a categoria em português, curta e no singular. Exemplos: Rádio ODU, Rádio IDU, Antena de micro-ondas, Antena setorial, RRU, BBU, Placa, Módulo SFP, Switch, Roteador, OLT, ONU, DIO, Cordão óptico, Cabo óptico, Caixa de emenda, Cabo coaxial, Conector, Retificador, Bateria, Fonte, Guia de onda. \"marca\" é o fabricante (ex.: Huawei, Ericsson, Nokia, ZTE, NEC, Ceragon, SIAE, Furukawa, CommScope). \"modelo\" é o modelo comercial como está na etiqueta (ex.: RTN 950, RRU3959, AIR 3246, frequência/banda quando fizer parte do nome). \"pn\" é o part number, product number, BOM, item ou código do fabricante (ex.: 02311ABC, KRC 161 262/1), diferente do número de série. \"serie\" é o número de série (S/N, SN, Serial) se estiver legível. \"barras\" são os caracteres impressos junto ao código de barras principal da etiqueta, se legíveis e diferentes do número de série. \"quantidade\" é o número de unidades iguais visíveis; não conte duas vezes a mesma peça fotografada de ângulos diferentes. \"unidade\" é \"un\" para peças, \"m\" para cabo medido em metros, \"rolo\" para bobina. \"descricao\" é uma frase curta com detalhes úteis (banda/frequência, sub-banda Hi/Lo, conector, tipo de fibra, capacidade, estado aparente). \"confianca\" é alta, media ou baixa. Use \"\" quando não conseguir ler um campo. Nunca invente modelo, part number nem número de série.";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "metodo" }, 405);

  const auth = req.headers.get("Authorization") ?? "";
  const quem = await fetch(Deno.env.get("SUPABASE_URL") + "/rest/v1/rpc/estoque_entrar", {
    method: "POST",
    headers: { Authorization: auth, apikey: Deno.env.get("SUPABASE_ANON_KEY") ?? "", "Content-Type": "application/json" },
    body: "{}",
  });
  const membro = quem.ok ? await quem.json() : null;
  if (!membro || !membro.membro) return json({ erro: "sem_acesso" }, 403);

  const key = Deno.env.get("ANTHROPIC_API_KEY");
  if (!key) return json({ erro: "sem_chave" }, 503);

  // Aceita várias fotos do mesmo item (imagens: string[]) ou uma só (imagem: string), em base64 JPEG.
  let imagens: string[] = [];
  try {
    const body = await req.json();
    imagens = Array.isArray(body.imagens) ? body.imagens.map(String) : body.imagem ? [String(body.imagem)] : [];
  } catch (_) { /* corpo inválido */ }
  imagens = imagens.slice(0, 6);
  const ok = (s: string) => s.length > 0 && s.length < 4_000_000 && /^[A-Za-z0-9+/=]+$/.test(s);
  if (!imagens.length || !imagens.every(ok)) return json({ erro: "imagem" }, 400);

  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: Deno.env.get("ANTHROPIC_MODEL") ?? "claude-haiku-5-5",
      max_tokens: 600,
      messages: [{ role: "user", content: [
        ...imagens.map((data) => ({ type: "image", source: { type: "base64", media_type: "image/jpeg", data } })),
        { type: "text", text: PROMPT },
      ] }],
    }),
  });
  if (r.status === 429) return json({ erro: "limite" }, 429);
  if (!r.ok) return json({ erro: "ia" }, 502);

  const out = await r.json();
  const texto = (out.content ?? []).map((c: { text?: string }) => c.text ?? "").join("");
  const m = texto.match(/\{[\s\S]*\}/);
  try { return json(m ? JSON.parse(m[0]) : {}); } catch (_) { return json({}); }
});
