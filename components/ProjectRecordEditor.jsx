import { useId } from 'react';
import { ChevronDown } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog';
import { Field, FieldGroup, FieldLabel } from './ui/field';
import { Input } from './ui/input';
import { NativeSelect } from './ui/native-select';
import { Textarea } from './ui/textarea';
import { Button } from './ui/button';
import styles from './project-editor.module.css';

const projectGroups = [
  ['Informasi proyek', ['Nama', 'Klien', 'Model bisnis', 'PIC', 'Brief']],
  ['Spesifikasi produksi', ['Kategori film', 'Jenis film', 'Format', 'Target unit', 'Menit per unit']],
  ['Kontrak dan jadwal', ['Nilai kontrak', 'Status', 'Mulai', 'Tenggat']],
];
const episodeGroups = [
  ['Premis & Sinopsis', ['Premis / logline', 'Sinopsis']],
  ['Informasi episode', ['Episode', 'Judul', 'Target finished', 'PIC', 'Mulai']],
  ['Aset Visual', ['Asset Character Sheet', 'Asset Wardrobe', 'Asset Environment', 'Asset Prop & Vehicle', 'Moodboard']],
  ['Aset Adegan', ['Storyboard', 'OpenPose']],
  ['Aset Audio', ['Voice Over', 'Sound effect', 'Original Score']],
];
const plotGroups = [
  ['Konteks plot', ['Episode', 'Act', 'Kode plot', 'PIC']],
  ['Plot & prompt', ['Plot', 'Prompt', 'Tag aset', 'Status video', 'Retry', 'Catatan hasil']],
];
const sceneGroups = [
  ['Konteks scene', ['Episode', 'Plot', 'Kode scene', 'Urutan']],
  ['Scenario & produksi', ['Judul scene', 'Timecode', 'Scenario', 'Prompt', 'Aset referensi', 'Video']],
];

const contractFormat = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 20 });

function ProjectIntegerInput({ value, onValueChange, grouped, ...props }) {
  const format = number => number == null || number === '' ? '' : grouped ? contractFormat.format(number) : String(number);

  function change(event) {
    const input = event.currentTarget;
    const digits = grouped ? input.value.replaceAll('.', '') : input.value;
    if (!/^\d*$/.test(digits)) return;
    const number = digits === '' ? undefined : Number(digits);
    if (number !== undefined && !Number.isSafeInteger(number)) return;

    const digitsAfterCaret = input.value.slice(input.selectionStart).replaceAll('.', '').length;
    const display = format(number);
    if (input.value !== display) {
      let caret = display.length;
      for (let remaining = digitsAfterCaret; caret > 0 && remaining > 0; caret--) {
        if (display[caret - 1] !== '.') remaining--;
      }
      if (number === value && event.nativeEvent.inputType === 'deleteContentBackward' && display[caret - 1] === '.') {
        caret--;
      }
      input.value = display;
      input.setSelectionRange(caret, caret);
    }
    onValueChange(number);
  }

  return <Input {...props} type="text" inputMode="numeric" value={format(value)} onChange={change} />;
}

export default function ProjectRecordEditor({ tab, fields, draft, update, options, busy, error, save, close, openMedia, restoreFocus,
  requiredFields = [], readOnlyFields = [], mediaOptions = {}, fieldLabels = {}, onRemove, notice, title, description }) {
  const prefix = useId();
  const groups = tab === 'Proyek' ? projectGroups : tab === 'Episode' ? episodeGroups :
    tab === 'Storyline' ? plotGroups : tab === 'Scene' ? sceneGroups : [[null, fields.map(([name]) => name)]];
  function renderField(name) {
    const index = fields.findIndex(([key]) => key === name);
    const type = fields[index][1];
    const choices = options(name, type);
    const id = prefix + '-' + index;
    const multiReference = typeof type === 'string' && type.startsWith('@') && type.endsWith('[]');
    const selectedValues = Array.isArray(draft[name]) ? draft[name] : draft[name] ? [draft[name]] : [];
    const props = {
      id, required: index === 0 || requiredFields.includes(name), value: draft[name] ?? '',
      onChange: event => update(name, type === 'number' ? Number(event.target.value) : event.target.value),
    };
    return <Field key={name} className={type === 'textarea' ? styles.wide : undefined}>
      <FieldLabel id={multiReference ? id + '-label' : undefined} htmlFor={multiReference ? undefined : id}>{fieldLabels[name] ?? (name === 'Nama' && tab === 'Proyek' ? 'Nama proyek' : name === 'Nilai kontrak' ? 'Nilai kontrak (Rp)' : name)}</FieldLabel>
      {multiReference ? <details className="min-w-0">
          <summary className="flex min-h-9 cursor-pointer list-none items-center justify-between gap-2 rounded-md border border-input bg-background px-3 py-2 text-sm [&::-webkit-details-marker]:hidden">
            <span className="min-w-0 truncate">{selectedValues.length ? selectedValues.length + ' aset dipilih' : 'Pilih aset…'}</span>
            <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground"/>
          </summary>
          <div role="group" aria-labelledby={id + '-label'} className="mt-1 grid max-h-56 gap-1 overflow-y-auto rounded-md border border-input bg-background p-2 shadow-sm">
            {choices?.length ? choices.map(([value, label]) => <label key={value} className="flex min-h-11 cursor-pointer items-center gap-3 rounded px-2 py-1 text-sm hover:bg-muted">
              <input type="checkbox" className="size-4 shrink-0 accent-primary" style={{width:16,height:16,minWidth:16,maxWidth:16,flex:"0 0 16px"}} checked={selectedValues.includes(value)}
                onChange={event => update(name, event.target.checked ? [...new Set([...selectedValues, value])] : selectedValues.filter(item => item !== value))}/>
              <span className="min-w-0 break-words">{label}</span>
            </label>) : <span className="px-2 py-3 text-xs text-muted-foreground">Belum ada data yang bisa dipilih pada proyek ini.</span>}
          </div>
        </details>
        : choices ? <><NativeSelect {...props}><option value="">Pilih…</option>{choices.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</NativeSelect>
          {!choices.length&&<span className="text-xs text-muted-foreground">Belum ada data yang bisa dipilih pada proyek ini.</span>}</>
        : type === 'textarea' ? <Textarea rows={3} {...props}/>
        : type === 'file' ? <><Input id={id} type="file" accept={mediaOptions[name]} required={props.required && !draft[name]}
          onChange={e => e.target.files[0] && update(name, e.target.files[0])}/>{draft[name]?.key && <Button variant="link" type="button" onClick={() => openMedia(draft[name])}>{draft[name].name}</Button>}</>
        : tab === 'Proyek' && (name === 'Nilai kontrak' || name === 'Target unit') ?
          <ProjectIntegerInput id={id} required={props.required} value={props.value}
            grouped={name === 'Nilai kontrak'} onValueChange={value => update(name, value)} />
        : <Input {...props} readOnly={readOnlyFields.includes(name)} type={type} min={type === 'number' ? 0 : undefined}
          step={name === 'Menit per unit' && tab === 'Proyek' ? 'any' : undefined}/>}
    </Field>;
  }
  return <Dialog open onOpenChange={open => { if (!open && !busy) close(); }}>
      <DialogContent {...(!description && {'aria-describedby':undefined})} className={`${styles.dialog} ${tab === 'Episode' ? styles.episodeDialog : ''} ${['Storyline','Scene'].includes(tab) ? styles.storyDialog : ''}`} showCloseButton={!busy}
      onCloseAutoFocus={event => {event.preventDefault(); restoreFocus?.focus();}}>
      <DialogHeader className={styles.heading}>
        <DialogTitle>{title || ((draft.id ? 'Edit ' : 'Tambah ') + tab)}</DialogTitle>
        {description && <DialogDescription>{description}</DialogDescription>}
      </DialogHeader>
      <form onSubmit={save} className={styles.form}>
        <div className={tab === 'Episode' ? `${styles.body} ${styles.episodeBody}` : styles.body}><div className={tab === 'Episode' ? styles.episodeColumns : undefined}>{groups.map(([title, names]) => <fieldset key={title || tab} disabled={busy} className={styles.group}>
          {title && <legend>{title}</legend>}
          {notice && <p className="mb-4 text-muted-foreground">{notice}</p>}
          <FieldGroup className={styles.grid}>{names.filter(name => fields.some(([label]) => label === name)).map(renderField)}</FieldGroup>
        </fieldset>)}</div></div>
        {error && <p role="alert" className={styles.error}>{error}</p>}
        <footer className={styles.footer}>{onRemove&&<Button variant="destructive" className="mr-auto" type="button" disabled={busy} onClick={onRemove}>Hapus</Button>}<Button variant="outline" type="button" disabled={busy} onClick={close}>Batal</Button><Button type="submit" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan'}</Button></footer>
      </form>
    </DialogContent>
  </Dialog>;
}
