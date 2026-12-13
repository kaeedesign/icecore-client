/** Asks before something happens, in the look of the launcher. */
export function askConfirm(question: string, action = 'OK', danger = false): Promise<boolean> {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'ask';
    const text = document.createElement('p');
    text.textContent = question;
    const actions = document.createElement('div');
    const button = (label: string, className: string, value: string) => {
      const element = document.createElement('button');
      element.type = 'button';
      element.className = className;
      element.textContent = label;
      element.addEventListener('click', () => dialog.close(value));
      return element;
    };
    const cancel = button('Cancel', 'ask-cancel', '');
    const yes = button(action, danger ? 'ask-yes danger' : 'ask-yes', 'yes');
    actions.append(cancel, yes);
    dialog.append(text, actions);
    dialog.setAttribute('aria-label', question);
    // Keys must not reach the launcher behind it.
    dialog.addEventListener('keydown', (event) => event.stopPropagation());
    dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(''); });
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(dialog.returnValue === 'yes');
    });
    document.body.append(dialog);
    dialog.showModal();
    (danger ? cancel : yes).focus();
  });
}

type Choice = { label: string; value: string; main?: boolean };

/** Asks to pick one of a few actions. Resolves with its value, or "" when closed. */
export function askChoice(question: string, note: string, choices: Choice[]): Promise<string> {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'ask ask-wide';
    const text = document.createElement('p');
    text.textContent = question;
    dialog.append(text);
    if (note) {
      const small = document.createElement('small');
      small.className = 'ask-note';
      small.textContent = note;
      dialog.append(small);
    }
    const actions = document.createElement('div');
    for (const choice of [{ label: 'Cancel', value: '' }, ...choices]) {
      const element = document.createElement('button');
      element.type = 'button';
      element.className = choice.value === '' ? 'ask-cancel' : 'main' in choice && choice.main ? 'ask-yes' : 'ask-cancel';
      element.textContent = choice.label;
      element.addEventListener('click', () => dialog.close(choice.value));
      actions.append(element);
    }
    dialog.append(actions);
    dialog.setAttribute('aria-label', question);
    dialog.addEventListener('keydown', (event) => event.stopPropagation());
    dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(''); });
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(dialog.returnValue);
    });
    document.body.append(dialog);
    dialog.showModal();
  });
}

/** Shows a result. With "big" the text is shown large, with a button that copies it. */
export function showMessage(title: string, lines: string[], big?: string): Promise<void> {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'ask ask-wide';
    const text = document.createElement('p');
    text.textContent = title;
    dialog.append(text);
    if (big) {
      const value = document.createElement('output');
      value.className = 'ask-big';
      value.textContent = big;
      dialog.append(value);
    }
    for (const line of lines) {
      const small = document.createElement('small');
      small.className = 'ask-note';
      small.textContent = line;
      dialog.append(small);
    }
    const actions = document.createElement('div');
    if (big) {
      const copy = document.createElement('button');
      copy.type = 'button';
      copy.className = 'ask-cancel';
      copy.textContent = 'Copy';
      copy.addEventListener('click', () => {
        void navigator.clipboard.writeText(big).then(() => { copy.textContent = 'Copied'; }, () => { copy.textContent = 'Could not copy'; });
      });
      actions.append(copy);
    }
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'ask-yes';
    close.textContent = 'OK';
    close.addEventListener('click', () => dialog.close());
    actions.append(close);
    dialog.append(actions);
    dialog.setAttribute('aria-label', title);
    dialog.addEventListener('keydown', (event) => event.stopPropagation());
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve();
    });
    document.body.append(dialog);
    dialog.showModal();
    close.focus();
  });
}
