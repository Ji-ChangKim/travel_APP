// Android 글자 표시는 한글 음절 사이마다 줄을 바꿀 수 있어 단어 중간이 끊긴다.
// 음절 사이에 보이지 않는 연결 문자(U+2060)를 넣어 띄어쓰기에서만 줄이 바뀌게 한다.
const hangulSyllablePair = /([가-힣])(?=[가-힣])/g;

export function keepKoreanWords(text: string): string {
  return text.replace(hangulSyllablePair, '$1⁠');
}
