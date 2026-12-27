// 把两句完整的话接在一起。西文隔一个空格；译文以全角句号收尾时不隔。只接整句，不拼碎片。
export const both = (a: string, b: string) => (a && b ? a + (/[\u3002\uff01\uff1f\u300d]$/.test(a) ? '' : ' ') + b : a || b);
