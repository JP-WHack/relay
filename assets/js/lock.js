(function () {
  'use strict';
  const { $ } = R;
  const box = $('[data-lock]'), form = $('[data-unlock]'), err = $('[data-err]', form), btn = $('button[type=submit]', form);
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const pw = $('#u-pw').value;
    if (!pw) { err.textContent = '閲覧パスワードを入れてください。'; err.hidden = false; return; }
    btn.disabled = true; err.hidden = true;
    try {
      await R.api('unlock', { drop: box.dataset.lock, password: pw });
      btn.firstElementChild.textContent = '通りました';
      location.reload();
    } catch (ex) {
      err.textContent = ex.message; err.hidden = false;
      $('.fl', form).classList.add('is-invalid');
      btn.disabled = false;
    }
  });
})();
