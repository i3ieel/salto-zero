package com.gabriel.saltozero;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.util.List;
import java.util.Locale;

/**
 * Provider próprio e mínimo para o shareDiagnostic() da ponte JS.
 *
 * Serve, SOMENTE para leitura, o arquivo de diagnóstico que o próprio
 * app gravou em cacheDir/diagnostics/. Não é exportado: outro app só
 * lê se receber o grant temporário (FLAG_GRANT_READ_URI_PERMISSION)
 * ao ser escolhido no chooser de compartilhamento.
 *
 * URI aceita: content://com.gabriel.saltozero.diagnostics/diagnostics/<arquivo>
 * Qualquer outro caminho, nome fora do padrão validado ou tentativa de
 * sair da pasta diagnostics (path traversal, symlink) é recusado.
 * Nada aqui lista diretórios nem aceita escrita.
 */
public class DiagnosticFileProvider extends ContentProvider {

    static final String AUTHORITY = "com.gabriel.saltozero.diagnostics";
    static final String DIAGNOSTICS_DIR = "diagnostics";

    @Override
    public boolean onCreate() {
        return true;
    }

    /** Resolve a URI para o arquivo dentro de cache/diagnostics, ou null. */
    private File resolve(Uri uri) {
        if (getContext() == null) return null;
        List<String> segments = uri.getPathSegments();
        if (segments.size() != 2 || !DIAGNOSTICS_DIR.equals(segments.get(0))) {
            return null;
        }
        String filename = segments.get(1);
        if (!MainActivity.isValidDiagnosticFilename(filename)) return null;
        try {
            File dir = new File(getContext().getCacheDir(), DIAGNOSTICS_DIR)
                    .getCanonicalFile();
            File file = new File(dir, filename).getCanonicalFile();
            // O pai canônico tem que ser exatamente a pasta diagnostics:
            // bloqueia "..", separadores e symlink para fora do cache.
            if (!dir.equals(file.getParentFile())) return null;
            return file;
        } catch (IOException e) {
            return null;
        }
    }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode)
            throws FileNotFoundException {
        if (!"r".equals(mode)) {
            throw new FileNotFoundException("somente leitura");
        }
        File file = resolve(uri);
        if (file == null || !file.isFile()) {
            throw new FileNotFoundException("arquivo de diagnóstico não encontrado");
        }
        return ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override
    public Cursor query(Uri uri, String[] projection, String selection,
                        String[] selectionArgs, String sortOrder) {
        File file = resolve(uri);
        if (file == null || !file.isFile()) return null;
        MatrixCursor cursor = new MatrixCursor(
                new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE});
        cursor.addRow(new Object[]{file.getName(), file.length()});
        return cursor;
    }

    @Override
    public String getType(Uri uri) {
        File file = resolve(uri);
        if (file == null) return null;
        String name = file.getName().toLowerCase(Locale.ROOT);
        if (name.endsWith(".json")) return "application/json";
        if (name.endsWith(".csv")) return "text/csv";
        if (name.endsWith(".md")) return "text/markdown";
        if (name.endsWith(".txt") || name.endsWith(".log")) return "text/plain";
        return "application/octet-stream";
    }

    @Override
    public Uri insert(Uri uri, ContentValues values) {
        throw new UnsupportedOperationException("somente leitura");
    }

    @Override
    public int update(Uri uri, ContentValues values, String selection,
                      String[] selectionArgs) {
        throw new UnsupportedOperationException("somente leitura");
    }

    @Override
    public int delete(Uri uri, String selection, String[] selectionArgs) {
        throw new UnsupportedOperationException("somente leitura");
    }
}
