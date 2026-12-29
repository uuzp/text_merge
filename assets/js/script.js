(() => {
    const fileInput = document.getElementById('fileInput');
    const fileList = document.getElementById('fileList');
    const rowTemplate = document.getElementById('fileRow').content.firstElementChild;
    const clearButton = document.getElementById('clearAllButton');
    const nameInput = document.getElementById('mergedFileName');
    const mergeButton = document.getElementById('mergeButton');
    const encodingButton = document.getElementById('encodingButton');
    const encodingMenu = document.getElementById('encodingMenu');
    let selectedEncoding = encodingMenu.querySelector('[aria-checked="true"]');

    // Map 负责去重和查找；列表中的实际顺序就是合并顺序。
    const files = new Map();

    fileInput.addEventListener('change', () => {
        const rows = document.createDocumentFragment();
        for (const file of fileInput.files) {
            if (!/\.txt$/i.test(file.name)) continue;
            const key = [file.name, file.size, file.lastModified].join('::');
            if (files.has(key)) continue;

            const row = rowTemplate.cloneNode(true);
            row.dataset.key = key;
            const name = row.querySelector('.file-name');
            name.textContent = file.name;
            name.title = file.name;
            const button = row.querySelector('button');
            button.title = `删除 ${file.name}`;
            button.setAttribute('aria-label', button.title);
            rows.append(row);
            files.set(key, file);
        }
        fileList.append(rows);
        fileInput.value = '';
    });

    fileList.addEventListener('click', (event) => {
        const button = event.target.closest('.delete-file-button');
        if (!button) return;
        const row = button.closest('li');
        const restoreFocus = button.matches(':focus-visible');
        const next = row.nextElementSibling || row.previousElementSibling;
        if (row === draggedRow || row === dropTarget) resetDrag();
        files.delete(row.dataset.key);
        row.remove();
        if (restoreFocus) (next?.querySelector('button') || fileInput).focus();
        navigator.vibrate?.(50);
    });

    clearButton.addEventListener('click', () => {
        resetDrag();
        files.clear();
        fileList.replaceChildren();
    });

    function moveRow(row, target) {
        if (!target || row === target) return;
        // 向下移动时插在目标之后，向上时插在目标之前。
        if (row.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_FOLLOWING) {
            target.after(row);
        } else {
            target.before(row);
        }
    }

    fileList.addEventListener('keydown', (event) => {
        if (!event.altKey || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
        const row = event.target.closest('li');
        if (!row) return;
        event.preventDefault();
        moveRow(row, event.key === 'ArrowUp' ? row.previousElementSibling : row.nextElementSibling);
        event.target.focus();
    });

    let draggedRow = null;
    let dropTarget = null;

    function highlightTarget(row) {
        if (dropTarget === row) return;
        dropTarget?.classList.remove('dragover');
        dropTarget = row;
        dropTarget?.classList.add('dragover');
    }

    function resetDrag() {
        highlightTarget(null);
        draggedRow?.classList.remove('dragging');
        draggedRow = null;
    }

    // 只接受本列表发起的拖动，不把外部拖入的文本当作文件下标。
    fileList.addEventListener('dragstart', (event) => {
        const row = event.target.closest('li');
        if (!row || draggedRow) {
            event.preventDefault();
            return;
        }
        draggedRow = row;
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('application/x-text-merge-row', 'move');
        row.classList.add('dragging');
    });

    fileList.addEventListener('dragover', (event) => {
        if (!draggedRow) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
        highlightTarget(event.target.closest('li'));
    });

    fileList.addEventListener('dragleave', (event) => {
        if (!fileList.contains(event.relatedTarget)) highlightTarget(null);
    });

    fileList.addEventListener('drop', (event) => {
        event.preventDefault();
        if (draggedRow) moveRow(draggedRow, event.target.closest('li'));
        resetDrag();
    });

    fileList.addEventListener('dragend', resetDrag);

    // 触屏仅从把手开始排序，文件名区域保留原生滚动。
    fileList.addEventListener('touchstart', (event) => {
        if (event.touches.length !== 1) {
            resetDrag();
            return;
        }
        const handle = event.target.closest('.drag-handle');
        if (!handle) return;
        draggedRow = handle.closest('li');
        draggedRow.classList.add('dragging');
    }, { passive: true });

    fileList.addEventListener('touchmove', (event) => {
        if (!draggedRow) return;
        const { clientX, clientY } = event.touches[0];
        highlightTarget(document.elementFromPoint(clientX, clientY)?.closest('#fileList li'));
    }, { passive: true });

    fileList.addEventListener('touchend', () => {
        if (draggedRow) moveRow(draggedRow, dropTarget);
        resetDrag();
    });
    fileList.addEventListener('touchcancel', resetDrag);

    function setMenuOpen(open) {
        encodingMenu.hidden = !open;
        encodingButton.setAttribute('aria-expanded', String(open));
        if (!open) return;
        const { top, bottom } = encodingButton.getBoundingClientRect();
        const spaceBelow = window.innerHeight - bottom;
        encodingMenu.classList.toggle('above', spaceBelow < encodingMenu.offsetHeight + 8 && top > spaceBelow);
        selectedEncoding.focus();
    }

    encodingButton.addEventListener('click', () => setMenuOpen(encodingMenu.hidden));

    encodingMenu.addEventListener('click', (event) => {
        const option = event.target.closest('[data-encoding]');
        if (!option) return;
        selectedEncoding.setAttribute('aria-checked', 'false');
        selectedEncoding = option;
        option.setAttribute('aria-checked', 'true');
        setMenuOpen(false);
        encodingButton.focus();
    });

    encodingMenu.addEventListener('keydown', (event) => {
        const first = encodingMenu.firstElementChild;
        const last = encodingMenu.lastElementChild;
        switch (event.key) {
            case 'ArrowUp': (event.target.previousElementSibling || last).focus(); break;
            case 'ArrowDown': (event.target.nextElementSibling || first).focus(); break;
            case 'Home': first.focus(); break;
            case 'End': last.focus(); break;
            case 'Escape': setMenuOpen(false); encodingButton.focus(); break;
            default: return;
        }
        event.preventDefault();
    });

    function closeOutsideMenu(event) {
        if (!encodingMenu.hidden && !event.target.closest('.encoding-panel')) setMenuOpen(false);
    }
    document.addEventListener('click', closeOutsideMenu);
    document.addEventListener('focusin', closeOutsideMenu);

    function readWithFileReader(file, asText) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(reader.error);
            if (asText) reader.readAsText(file, 'utf-8');
            else reader.readAsArrayBuffer(file);
        });
    }

    async function readChapterContent(file, mode) {
        if (typeof TextDecoder !== 'function') {
            if (mode !== 'auto' && mode !== 'utf-8') throw new Error(`不支持 ${mode}`);
            return readWithFileReader(file, true);
        }

        const buffer = await (file.arrayBuffer ? file.arrayBuffer() : readWithFileReader(file, false));
        const encodings = mode === 'auto' ? ['utf-8', 'gb18030', 'big5'] : [mode];
        let lastError;
        for (const encoding of encodings) {
            try {
                const text = new TextDecoder(encoding, { fatal: true }).decode(buffer);
                if (encoding !== 'utf-8') return text;

                // 校验通过的 UTF-8 可直接写入 Blob，跳过开头的 BOM，省去重新编码。
                const bytes = new Uint8Array(buffer);
                const hasBom = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
                return hasBom ? bytes.subarray(3) : bytes;
            } catch (error) {
                lastError = error;
            }
        }
        throw lastError;
    }

    class FileReadError extends Error {}

    async function readChapter(file, number, mode) {
        try {
            const content = await readChapterContent(file, mode);
            const title = file.name.replace(/\.txt$/i, '');
            return [`第${number}章 ${title}\n`, content, '\n\n'];
        } catch (error) {
            throw new FileReadError(`无法读取「${file.name}」，请检查文件或切换文本编码后重试。`, { cause: error });
        }
    }

    async function mergeFiles(queue, mode) {
        // 小文件并行读取；按输入字节限制每批大小，超出上限的单个文件独立处理。
        const maxFiles = 8;
        const maxBytes = 8 * 1024 * 1024;
        const chunks = [];
        let index = 0;
        while (index < queue.length) {
            const batch = [];
            let bytes = 0;
            while (index < queue.length && batch.length < maxFiles) {
                const file = queue[index];
                if (batch.length && bytes + file.size > maxBytes) break;
                batch.push(readChapter(file, index + 1, mode));
                bytes += file.size;
                index++;
            }
            // Promise.all 按传入顺序返回；每批转为 Blob 后即可释放解码字符串。
            const chapters = await Promise.all(batch);
            chunks.push(new Blob(chapters.flat()));
        }
        return new Blob(chunks, { type: 'text/plain;charset=utf-8' });
    }

    function download(blob, filename) {
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = filename;
        document.body.append(link);
        link.click();
        link.remove();
        // 留出时间让浏览器接管下载，再释放对象 URL。
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    }

    mergeButton.addEventListener('click', async () => {
        if (mergeButton.disabled) return;
        if (!files.size) {
            alert('请先选择 TXT 文件！');
            return;
        }

        // 在首次异步读取前固定本次任务，后续列表、编码和文件名修改只影响下次合并。
        const queue = Array.from(fileList.children, row => files.get(row.dataset.key));
        const mode = selectedEncoding.dataset.encoding;
        const name = nameInput.value.trim().replace(/\.txt$/i, '').trim();
        const filename = (name || 'mango').replace(/[\\/:*?"<>|]+/g, '_') + '.txt';
        mergeButton.disabled = true;
        mergeButton.setAttribute('aria-busy', 'true');
        try {
            const blob = await mergeFiles(queue, mode);
            download(blob, filename);
        } catch (error) {
            console.error(error);
            alert(error instanceof FileReadError ? error.message : '无法生成下载文件，请减少文件数量或大小后重试。');
        } finally {
            mergeButton.disabled = false;
            mergeButton.removeAttribute('aria-busy');
        }
    });
})();
