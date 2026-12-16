// 포매터: Prettier(브라우저용)로 코드 모양을 정리한다. 버튼을 누를 때만 불러온다.
export async function formatCode(code: string): Promise<{ ok: true; code: string } | { ok: false; message: string; line?: number }> {
  const [prettier, babel, estree] = await Promise.all([
    import("prettier/standalone"),
    import("prettier/plugins/babel"),
    import("prettier/plugins/estree"),
  ]);
  try {
    const out = await prettier.format(code, {
      parser: "babel",
      plugins: [babel, estree],
      printWidth: 100,
      tabWidth: 2,
      singleQuote: true,
      trailingComma: "es5",
    });
    return { ok: true, code: out };
  } catch (e) {
    const err = e as Error & { loc?: { start?: { line: number } } };
    return { ok: false, message: "문법 오류가 있어 정리하지 못했습니다. 먼저 구문 검사로 오류를 고쳐 주세요.", line: err.loc?.start?.line };
  }
}
