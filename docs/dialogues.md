# Dialogue audio

Audio → Voice Over & Dialogue uses dialogue records rather than one recording per character.

- `project_dialogues`: UUID, episode/scene identity, speaker asset UUID, spoken text, direction, source provenance and comments.
- `project_dialogue_shots`: many-to-many shot references within the dialogue's scene.
- `project_dialogue_media`: immutable MP3 takes, file metadata, uploader, duration and approval state. The dialogue selects the active take.

The `/api/erp-project-studio?dialogues=1` route uses existing ERP authentication and project authorization. Only editors can create/edit/archive dialogues or attach media. Approvers can review and append comments; Viewers can only read. Approvers and Viewers cannot download, even after approval. Signed Cloudeka URLs are issued only after scoped media authorization.

Apply `supabase/migrations/20261211010000_project_dialogues.sql` through the normal database workflow before activating this application version. EP01 production text and its import script are kept outside the public repository. An import must match the existing episode and scene UUIDs and preserve subsequent manual edits on reruns. Unmatched speakers and shot assignments must be reviewed; stale script character codes must never override current catalog identity.

Brick → Dialog uses one square per dialogue and the presence of the active MP3 take, independently of approval. Existing voice assets and their files are retained.

Shot panels read the same dialogue records through the scene-scoped Studio endpoint. Audio prompts are derived from the current speaker identity, voice type, dialogue and expression segments; they are not copied into the visual master or shot prompt. Unassigned scene dialogue requires an explicit same-scene shot link. A line can be linked to several shots. Existing shot dialogue text remains available as a collapsed legacy note.

Validation: `node --test dialogues.test.mjs project-brick.test.mjs`. The production activation script also includes transactional database role checks whose synthetic changes roll back before commit.
