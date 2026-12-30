import joplin from 'api';
import { MenuItemLocation } from 'api/types';
import { auditAttachments, AuditResult, extractResourceIds, NoteRef, renderPanelHtml, ResourceRef } from './audit';

interface PaginatedResponse<T> {
	items: T[];
	has_more: boolean;
}

async function fetchAll<T>(path: string[], fields: string[]): Promise<T[]> {
	const items: T[] = [];
	let page = 1;
	while (true) {
		const response: PaginatedResponse<T> = await joplin.data.get(path, {
			fields,
			limit: 100,
			page,
		});
		items.push(...response.items);
		if (!response.has_more) break;
		page += 1;
	}
	return items;
}

async function checkUnavailableResources(notes: NoteRef[], resources: ResourceRef[]): Promise<Record<string, string>> {
	const existingIds = new Set(resources.map(r => r.id.toLowerCase()));
	const referencedIds = new Set<string>();
	for (const note of notes) {
		for (const id of extractResourceIds(note.body)) {
			if (existingIds.has(id)) referencedIds.add(id);
		}
	}

	const unavailableReasons: Record<string, string> = {};
	for (const id of referencedIds) {
		try {
			await joplin.data.get(['resources', id, 'file']);
		} catch (error) {
			const message = error instanceof Error ? error.message : 'Unavailable locally';
			unavailableReasons[id] = message;
		}
	}
	return unavailableReasons;
}

joplin.plugins.register({
	onStart: async function() {
		const panel = await joplin.views.panels.create('attachment-audit-panel');
		await joplin.views.panels.addScript(panel, './panel.css');
		await joplin.views.panels.addScript(panel, './panel.js');

		let lastResult: AuditResult | null = null;
		let scanning = false;

		const updateView = async (error?: string) => {
			await joplin.views.panels.setHtml(panel, renderPanelHtml(lastResult, scanning, error));
		};

		const runScan = async () => {
			if (scanning) return;
			scanning = true;
			await updateView();
			try {
				const [notes, resources] = await Promise.all([
					fetchAll<NoteRef>(['notes'], ['id', 'title', 'body']),
					fetchAll<ResourceRef>(['resources'], ['id', 'title', 'size', 'file_extension']),
				]);
				const unavailableReasons = await checkUnavailableResources(notes, resources);
				lastResult = auditAttachments(notes, resources, unavailableReasons);
				scanning = false;
				await updateView();
			} catch (error) {
				scanning = false;
				const message = error instanceof Error ? error.message : String(error);
				await updateView(`Scan failed: ${message}`);
			}
		};

		await joplin.views.panels.onMessage(panel, async (message: { name: string; noteId?: string }) => {
			if (message.name === 'scan') {
				await runScan();
			} else if (message.name === 'openNote' && message.noteId) {
				await joplin.commands.execute('openNote', message.noteId);
			}
		});

		await joplin.commands.register({
			name: 'attachmentAuditTogglePanel',
			label: 'Toggle Attachment Audit panel',
			execute: async () => {
				const visible = await joplin.views.panels.visible(panel);
				await joplin.views.panels.show(panel, !visible);
			},
		});

		await joplin.commands.register({
			name: 'attachmentAuditScan',
			label: 'Scan notes for attachment issues',
			execute: async () => {
				await joplin.views.panels.show(panel, true);
				await runScan();
			},
		});

		await joplin.views.menuItems.create(
			'attachmentAuditToggleMenuItem',
			'attachmentAuditTogglePanel',
			MenuItemLocation.Tools,
		);

		await joplin.views.menuItems.create(
			'attachmentAuditScanMenuItem',
			'attachmentAuditScan',
			MenuItemLocation.Tools,
		);

		await updateView();
	},
});
