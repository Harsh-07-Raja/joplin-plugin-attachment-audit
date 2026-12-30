document.addEventListener('click', (event) => {
	const target = event.target.closest('[data-action]');
	if (!target) return;

	const action = target.getAttribute('data-action');
	if (action === 'scan') {
		event.preventDefault();
		webviewApi.postMessage({ name: 'scan' });
	} else if (action === 'openNote') {
		event.preventDefault();
		const noteId = target.getAttribute('data-note-id');
		if (noteId) {
			webviewApi.postMessage({ name: 'openNote', noteId });
		}
	}
});
