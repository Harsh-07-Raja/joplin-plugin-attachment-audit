import { auditAttachments, escapeHtml, extractResourceIds, renderPanelHtml } from './audit';

const ID_1 = '11111111111111111111111111111111';
const ID_2 = '22222222222222222222222222222222';
const ID_3 = '33333333333333333333333333333333';
const ID_MISSING = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';

describe('audit', () => {
	test.each([
		['empty body', '', []],
		['markdown image and link', `![img](:/${ID_1}) and [doc](:/${ID_2})`, [ID_1, ID_2]],
		['html src and duplicates', `<img src=":/${ID_1.toUpperCase()}"/><a href=":/${ID_1}">x</a>`, [ID_1]],
		['ignores non-resource paths', 'https://example.com/:/notanid and :/1234', []],
	])('extractResourceIds handles %s', (_name, body, expected) => {
		expect(extractResourceIds(body)).toEqual(expected);
	});

	it('classifies missing, unavailable, and orphaned attachments', () => {
		const result = auditAttachments(
			[
				{ id: 'n1', title: 'Alpha', body: `![a](:/${ID_1}) [m](:/${ID_MISSING})` },
				{ id: 'n2', title: '', body: `[b](:/${ID_2})` },
			],
			[
				{ id: ID_1, title: 'ready.png', size: 1200 },
				{ id: ID_2, title: 'manual.pdf', size: 4096 },
				{ id: ID_3, title: 'unused.txt', size: 50 },
			],
			{
				[ID_2]: 'Resource not ready: notDownloaded',
			},
		);

		expect(result.summary).toEqual({
			totalNotes: 2,
			totalResources: 3,
			missingCount: 1,
			unavailableCount: 1,
			orphanedCount: 1,
		});
		expect(result.missing).toEqual([
			{ resourceId: ID_MISSING, notes: [{ id: 'n1', title: 'Alpha' }] },
		]);
		expect(result.unavailable).toEqual([
			{
				resource: { id: ID_2, title: 'manual.pdf', size: 4096 },
				reason: 'Resource not ready: notDownloaded',
				notes: [{ id: 'n2', title: '(Untitled)' }],
			},
		]);
		expect(result.orphaned).toEqual([
			{ id: ID_3, title: 'unused.txt', size: 50 },
		]);
	});

	it('escapes HTML in rendered panel output', () => {
		expect(escapeHtml('<script>alert("x")</script>')).toBe('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');
		const result = auditAttachments(
			[{ id: 'n1', title: '<b>Note</b>', body: `:/${ID_MISSING}` }],
			[],
		);
		const html = renderPanelHtml(result, false);
		expect(html).toContain('&lt;b&gt;Note&lt;/b&gt;');
		expect(html).not.toContain('<b>Note</b>');
	});
});
