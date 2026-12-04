// Swaps tokens back for real values in the officer's browser, only at render time.
const TOKEN = /(\[(?:CLIENT|EMAIL|PHONE|ADDRESS|SSN|ACCOUNT|AMOUNT)_\d+(?:_FIRST|_LAST)?\])/;

export function render(element, maskedText, mapping, reveal) {
  element.replaceChildren(...maskedText.split(TOKEN).map((piece, i) => {
    if (i % 2 === 0) return document.createTextNode(piece);
    const mark = document.createElement('mark');
    mark.textContent = reveal ? (mapping[piece] ?? piece) : piece; // textContent prevents HTML injection
    mark.title = piece;
    return mark;
  }));
}
