import base64
import pymupdf


def render_page(data, page, passage):
    with pymupdf.open(stream=data, filetype="pdf") as doc:
        pg = doc[page - 1]
        rects = pg.search_for(passage)
        if not rects:
            words = passage.split()
            for i in range(0, len(words), 9):
                if len(words[i : i + 9]) >= 4:
                    rects.extend(pg.search_for(" ".join(words[i : i + 9])))
        for r in rects:
            pg.draw_rect(r, color=None, fill=(1, 0.75, 0.05), fill_opacity=0.32)
        pix = pg.get_pixmap(
            matrix=pymupdf.Matrix(
                min(2, 1800 / max(pg.rect.width, pg.rect.height)),
                min(2, 1800 / max(pg.rect.width, pg.rect.height)),
            )
        )
        return dict(
            image=base64.b64encode(pix.tobytes()).decode(),
            total=len(doc),
            found=bool(rects),
        )
