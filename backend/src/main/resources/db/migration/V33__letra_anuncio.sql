-- Tipo de letra del aviso, elegido al publicarlo (pedido del propietario, 01/01/2027). Los anteriores siguen con la normal.
ALTER TABLE anuncios ADD COLUMN letra VARCHAR(20) NOT NULL DEFAULT 'NORMAL'
    CONSTRAINT ck_anuncios_letra CHECK (letra IN ('NORMAL', 'CLASICA', 'MANUSCRITA', 'MAQUINA', 'IMPACTO'));
