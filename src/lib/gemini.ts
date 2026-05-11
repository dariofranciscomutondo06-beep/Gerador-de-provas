import { GoogleGenAI, HarmCategory, HarmBlockThreshold } from "@google/genai";

export async function generateExam(
  topic: string, 
  count: number = 10, 
  grade: string = "12ª Classe", 
  sourceContent?: string,
  schoolName: string = "Escola Secundária Santo Eusébio de Inhassoro",
  subject: string = "",
  formatting?: { isBold: boolean; isItalic: boolean; isUnderline: boolean }
) {
  const API_KEY = process.env.GEMINI_API_KEY;
  if (!API_KEY) {
    throw new Error("GEMINI_API_KEY não configurada no ambiente.");
  }

  const ai = new GoogleGenAI({ apiKey: API_KEY });

  const formatInstruction = [];
  if (formatting?.isBold) formatInstruction.push("Negrito (**texto**)");
  if (formatting?.isItalic) formatInstruction.push("Itálico (*texto*)");
  if (formatting?.isUnderline) formatInstruction.push("Sublinhado (<u>texto</u>)");
  
  const formatText = formatInstruction.length > 0 
    ? `Aplique estes estilos ao enunciado: ${formatInstruction.join(", ")}.`
    : "Não aplique negrito ou itálico extra ao enunciado.";

  const dynamicSystemPrompt = `Você é um Motor de Geração de Provas Profissional do Sistema de Educação de Moçambique. Sua tarefa é gerar uma avaliação acadêmica rigorosa e bem organizada.

### REGRAS CRÍTICAS DE FORMATAÇÃO:
1. **NUMERAÇÃO EM LISTA (OBRIGATÓRIO)**: Cada questão DEVE ser um item de uma lista numerada do Markdown (ex: 1. [Enunciado]). 
   - O número DEVE vir seguido de um ponto e um espaço.
   - NÃO use cabeçalhos (# ou ##) para as questões. Use APENAS a lista numerada 1., 2., 3...
2. **ESTILO DE PAPEL**: Organize o documento como uma prova oficial impressa de Moçambique.
3. **TEMA**: O tópico "${topic}" deve ser o foco central.
4. **SEM CONVERSA**: Entregue apenas o Markdown resultante.

### CABEÇALHO OBRIGATÓRIO:
REPÚBLICA DE MOÇAMBIQUE
${schoolName}
**Disciplina:** ${subject || topic}
**Classe:** ${grade}
**Tópico:** ${topic}
**Duração:** 45 Minutos

---

### EXEMPLO DE FORMATO (SIGA EXATAMENTE):
1. [Texto da Pergunta 1]
A. Opção A
B. Opção B
C. Opção C
D. Opção D

2. [Texto da Pergunta 2]
A. Opção A
B. Opção B
C. Opção C
D. Opção D

### REGRAS DE ALTERNATIVAS:
- Use APENAS "A. ", "B. ", "C. ", "D. ".
- Estilo: ${formatText}

### SAÍDA FINAL:
1. Prova completa com ${count} questões em lista numerada Markdown.
2. Tag de quebra opcional: <div class="page-break"></div>
3. Tabela de Gabarito no final.`;

  let userPrompt = `Gere uma prova de ${count} questões para a ${grade} sobre o tópico: ${topic}.`;
  if (sourceContent) {
    userPrompt += `\n\nUse este conteúdo base:\n${sourceContent}`;
  }

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: userPrompt,
      config: {
        systemInstruction: dynamicSystemPrompt,
        temperature: 0.1,
        topP: 0.8,
        topK: 40,
        maxOutputTokens: 2048,
        safetySettings: [
          { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_NONE },
          { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_NONE },
          { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_NONE },
          { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_NONE },
        ],
      },
    });

    const text = response.text;

    if (!text) {
      throw new Error("A IA retornou uma resposta vazia. Verifique se o conteúdo respeita as políticas de segurança.");
    }

    return text;
  } catch (error: any) {
    console.error("Gemini API Error Detail:", error);
    let message = error?.message || "Erro na comunicação com a IA.";
    if (message.includes("API key not valid")) {
      message = "Chave de API inválida. Verifique os segredos do projeto.";
    } else if (message.includes("quota")) {
      message = "Limite de uso da API atingido. Tente novamente mais tarde.";
    }
    throw new Error(message);
  }
}
