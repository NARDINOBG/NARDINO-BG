const status = document.querySelector('#lab-status');
try {
  const response = await fetch('/NARDINO-BG/backgammon-board.html', {credentials:'omit'});
  if (!response.ok) throw new Error('Board source unavailable');

  // Read the production artwork and initial layout, never execute its game scripts.
  const source = document.createElement('template');
  source.innerHTML = await response.text();
  const templateBoard = source.content.querySelector('#board');
  const artStyles = [...source.content.querySelectorAll('style')].filter(
    node => node.textContent.includes('--board-art:url(') || node.textContent.includes('--board-key-burgundy:')
  );
  if (!artStyles.length || !templateBoard?.querySelector('.checker')) throw new Error('Board layout unavailable');

  const board = document.createElement('div');
  board.id = 'board';
  board.setAttribute('role', 'img');
  board.setAttribute('aria-label', 'Nardino backgammon board with the starting checker positions');
  const show = '.board-rails,#pieces,.lotus,.rail-well,.tray-well';
  for (const child of templateBoard.children) {
    if (!child.matches(show)) continue;
    const copy = child.cloneNode(true);
    copy.setAttribute('aria-hidden', 'true');
    board.append(copy);
  }
  const layout = document.querySelector('#lab-layout');
  for (const {textContent} of artStyles) {
    const style = document.createElement('style');
    style.textContent = textContent;
    layout.before(style);
  }
  status.replaceWith(board);
} catch (error) {
  status.textContent = 'The board could not load. Reload this page to try again.';
  console.error(error);
}
