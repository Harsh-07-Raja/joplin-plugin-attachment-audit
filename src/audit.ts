export interface NoteRef {
	id: string;
	title: string;
	body: string;
}

export interface ResourceRef {
	id: string;
	title: string;
	size?: number;
	file_extension?: string;
}

export interface MissingAttachment {
	resourceId: string;
	notes: { id: string; title: string }[];
}

export interface UnavailableAttachment {
	resource: ResourceRef;
	reason: string;
	notes: { id: string; title: string }[];
}

export interface AuditResult {
	missing: MissingAttachment[];
	unavailable: UnavailableAttachment[];
	orphaned: ResourceRef[];
	summary: {
		totalNotes: number;
		totalResources: number;
		missingCount: number;
		unavailableCount: number;
		orphanedCount: number;
	};
}

const RESOURCE_ID_REGEX = /:\/([a-f0-9]{32})\b/gi;

// Extracts unique lowercase 32-character Joplin resource IDs referenced via `:/<id>`.
export function extractResourceIds(body: string): string[] {
	if (!body) return [];
	const ids = new Set<string>();
	RESOURCE_ID_REGEX.lastIndex = 0;
	let match: RegExpExecArray | null;
	while ((match = RESOURCE_ID_REGEX.exec(body)) !== null) {
		ids.add(match[1].toLowerCase());
	}
	return Array.from(ids);
}

export function auditAttachments(
	notes: NoteRef[],
	resources: ResourceRef[],
	unavailableReasons: Record<string, string> = {},
): AuditResult {
	const resourceMap = new Map<string, ResourceRef>();
	for (const resource of resources) {
		resourceMap.set(resource.id.toLowerCase(), resource);
	}

	const referencesByResource = new Map<string, { id: string; title: string }[]>();

	for (const note of notes) {
		const referencedIds = extractResourceIds(note.body);
		for (const resourceId of referencedIds) {
			const list = referencesByResource.get(resourceId) ?? [];
			list.push({ id: note.id, title: note.title || '(Untitled)' });
			referencesByResource.set(resourceId, list);
		}
	}

	const missing: MissingAttachment[] = [];
	const unavailable: UnavailableAttachment[] = [];

	for (const [resourceId, referencingNotes] of referencesByResource.entries()) {
		const resource = resourceMap.get(resourceId);
		if (!resource) {
			missing.push({ resourceId, notes: referencingNotes });
			continue;
		}
		const reason = unavailableReasons[resourceId];
		if (reason) {
			unavailable.push({ resource, reason, notes: referencingNotes });
		}
	}

	const orphaned = resources.filter(resource => !referencesByResource.has(resource.id.toLowerCase()));

	missing.sort((a, b) => a.resourceId.localeCompare(b.resourceId));
	unavailable.sort((a, b) => (a.resource.title || a.resource.id).localeCompare(b.resource.title || b.resource.id));
	orphaned.sort((a, b) => (a.title || a.id).localeCompare(b.title || b.id));

	return {
		missing,
		unavailable,
		orphaned,
		summary: {
			totalNotes: notes.length,
			totalResources: resources.length,
			missingCount: missing.length,
			unavailableCount: unavailable.length,
			orphanedCount: orphaned.length,
		},
	};
}

export function escapeHtml(value: string): string {
	return value
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');
}

function formatSize(bytes?: number): string {
	if (!bytes || bytes <= 0) return '';
	if (bytes < 1024) return `${bytes} B`;
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
	return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function renderPanelHtml(result: AuditResult | null, scanning: boolean, error?: string): string {
	const header = `
		<div class="aa-header">
			<h2 class="aa-title">Attachment Audit</h2>
			<button class="aa-button" data-action="scan" ${scanning ? 'disabled' : ''}>
				${scanning ? 'Scanning...' : 'Scan Notes'}
			</button>
		</div>
	`;

	if (error) {
		return `<div class="aa-root">${header}<p class="aa-error">${escapeHtml(error)}</p></div>`;
	}

	if (!result) {
		return `
			<div class="aa-root">
				${header}
				<p class="aa-empty">Click <strong>Scan Notes</strong> to check for missing, unavailable (not downloaded), or orphaned attachments.</p>
			</div>
		`;
	}

	const { summary } = result;
	const summaryHtml = `
		<div class="aa-summary">
			<span>${summary.totalNotes} notes</span>
			<span>${summary.totalResources} resources</span>
			<span class="${summary.missingCount ? 'aa-warn' : ''}">${summary.missingCount} missing</span>
			<span class="${summary.unavailableCount ? 'aa-warn' : ''}">${summary.unavailableCount} unavailable</span>
			<span>${summary.orphanedCount} orphaned</span>
		</div>
	`;

	const renderNoteLinks = (notes: { id: string; title: string }[]) => notes
		.map(n => `<a href="#" class="aa-link" data-action="openNote" data-note-id="${escapeHtml(n.id)}">${escapeHtml(n.title)}</a>`)
		.join(', ');

	const missingSection = result.missing.length ? `
		<section class="aa-section">
			<h3>Missing References (${result.missing.length})</h3>
			<ul class="aa-list">
				${result.missing.map(item => `
					<li>
						<code class="aa-id">${escapeHtml(item.resourceId)}</code>
						<div class="aa-meta">Referenced in: ${renderNoteLinks(item.notes)}</div>
					</li>
				`).join('')}
			</ul>
		</section>
	` : '';

	const unavailableSection = result.unavailable.length ? `
		<section class="aa-section">
			<h3>Unavailable Locally (${result.unavailable.length})</h3>
			<ul class="aa-list">
				${result.unavailable.map(item => `
					<li>
						<div class="aa-item-title">${escapeHtml(item.resource.title || item.resource.id)}</div>
						<div class="aa-meta">${escapeHtml(item.reason)}</div>
						<div class="aa-meta">Referenced in: ${renderNoteLinks(item.notes)}</div>
					</li>
				`).join('')}
			</ul>
		</section>
	` : '';

	const orphanedSection = result.orphaned.length ? `
		<section class="aa-section">
			<h3>Orphaned Resources (${result.orphaned.length})</h3>
			<ul class="aa-list">
				${result.orphaned.map(item => {
					const size = formatSize(item.size);
					return `
						<li>
							<div class="aa-item-title">${escapeHtml(item.title || item.id)}${size ? ` <span class="aa-size">(${size})</span>` : ''}</div>
							<code class="aa-id">${escapeHtml(item.id)}</code>
						</li>
					`;
				}).join('')}
			</ul>
		</section>
	` : '';

	const allClear = !missingSection && !unavailableSection && !orphanedSection
		? '<p class="aa-ok">All attachments look healthy.</p>'
		: '';

	return `<div class="aa-root">${header}${summaryHtml}${allClear}${unavailableSection}${missingSection}${orphanedSection}</div>`;
}
