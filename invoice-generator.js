class InvoiceGenerator {
    constructor(options = {}) {
        this.doc = new window.jspdf.jsPDF();
        this.options = {
            companyName: 'XXXX',
            companyId: '000000T',
            primaryColor: '#1a1a1a',   // near-black for headings
            secondaryColor: '#555555',
            accentColor: '#25b45b',    // green accent (kept for customisation)
            fontSize: {
                small: 9,
                normal: 11,
                large: 14,
                title: 20
            },
            margins: {
                left: 15,
                right: 195,
                top: 20
            },
            // TVA rate — set to 0 to disable the TVA line
            tvaRate: 0.19,
            // Timbre fiscal fixed amount in millimes (1000 = 1.000 TND)
            fiscalStamp: 1000,
            // Logo: base64 data URL or null
            logo: null,
            // RIB owner name (second line under RIB)
            ribOwner: ''
        };
        Object.assign(this.options, options);
    }

    // ─── helpers ──────────────────────────────────────────────────────────────

    _setFont(size, color, style = 'normal') {
        this.doc.setFontSize(size);
        this.doc.setTextColor(color);
        this.doc.setFont('Helvetica', style);
    }

    _hex2rgb(hex) {
        const r = parseInt(hex.slice(1, 3), 16);
        const g = parseInt(hex.slice(3, 5), 16);
        const b = parseInt(hex.slice(5, 7), 16);
        return [r, g, b];
    }

    // ─── header ───────────────────────────────────────────────────────────────

    _drawHeader(invoiceNumber, invoiceDate) {
        const { left, right, top } = this.options.margins;

        // ── LEFT: logo + company block ──
        let logoHeight = 0;
        if (this.options.logo) {
            try {
                // Draw logo image — width 40 mm, auto height ≈ 25 mm
                this.doc.addImage(this.options.logo, 'PNG', left, top, 40, 25);
                logoHeight = 27;
            } catch (e) {
                logoHeight = 0;
            }
        }

        const nameY = top + logoHeight;
        this._setFont(this.options.fontSize.normal + 1, this.options.primaryColor, 'bold');
        this.doc.text(this.options.companyName, left, nameY);

        this._setFont(this.options.fontSize.small, this.options.secondaryColor);
        this.doc.text(`Identifiant unique : ${this.options.companyId}`, left, nameY + 6);

        // ── RIGHT: "FACTURE" title ──
        this._setFont(this.options.fontSize.title + 14, this.options.primaryColor, 'bold');
        this.doc.text('FACTURE', right, top + 10, { align: 'right' });

        this._setFont(this.options.fontSize.normal, this.options.primaryColor);
        this.doc.text(`# ${invoiceNumber}`, right, top + 19, { align: 'right' });

        // ── RIGHT: date label + total box (mirroring the PDF layout) ──
        const dateY  = nameY + 2;
        const totalBoxY = dateY + 8;

        this._setFont(this.options.fontSize.small, this.options.secondaryColor);
        this.doc.text('Date:', 130, dateY);
        this._setFont(this.options.fontSize.small, this.options.primaryColor);
        this.doc.text(invoiceDate, right, dateY, { align: 'right' });

        // We'll fill the total box after computing the total — store Y for later
        this._totalBoxY = totalBoxY;
    }

    // Called after totals are computed to draw the highlighted total box
    _drawTotalBox(grandTotal) {
        const right = this.options.margins.right;
        const y = this._totalBoxY;

        // Dark filled rectangle (130 → 195, height 12)
        const [r, g, b] = this._hex2rgb(this.options.primaryColor);
        this.doc.setFillColor(r, g, b);
        this.doc.rect(120, y - 5, 75, 12, 'F');

        // "Total:" label in white
        this.doc.setTextColor(255, 255, 255);
        this.doc.setFontSize(this.options.fontSize.normal);
        this.doc.setFont('Helvetica', 'bold');
        this.doc.text('Total:', 125, y + 2.5);

        // Amount in white, right-aligned
        this.doc.text(`${(grandTotal / 1000).toFixed(3)} TND`, right - 1, y + 2.5, { align: 'right' });
    }

    // ─── customer block ───────────────────────────────────────────────────────

    _drawCustomerDetails(customer) {
        const { left } = this.options.margins;
        let y = 65;

        this._setFont(this.options.fontSize.normal, this.options.primaryColor, 'bold');
        this.doc.text('À:', left, y);

        y += 7;
        this._setFont(this.options.fontSize.normal, this.options.primaryColor, 'bold');
        this.doc.text(customer.name, left, y);

        y += 6;
        this._setFont(this.options.fontSize.small, this.options.secondaryColor);
        if (customer.id)      { this.doc.text(`Identifiant unique : ${customer.id}`,  left, y); y += 5; }
        if (customer.address) { this.doc.text(customer.address,                        left, y); y += 5; }
        if (customer.phone)   { this.doc.text(`Téléphone : ${customer.phone}`,         left, y); y += 5; }
        if (customer.email)   { this.doc.text(`Email : ${customer.email}`,             left, y); y += 5; }
    }

    // ─── line items table ─────────────────────────────────────────────────────

    _drawLineItems(items) {
        const headers = [['Objet', 'Quantité', 'Prix unitaire', 'Montant']];
        let subtotal = 0;

        const body = items.map(item => {
            const total = item.quantity * item.unitPrice;
            subtotal += total;
            return [
                item.objet,
                item.quantity.toString(),
                `${(item.unitPrice / 1000).toFixed(3)} TND`,
                `${(total / 1000).toFixed(3)} TND`
            ];
        });

        this.doc.autoTable({
            startY: 100,
            head: headers,
            body: body,
            theme: 'grid',
            headStyles: {
                fillColor: [25, 25, 25],
                textColor: [255, 255, 255],
                fontStyle: 'bold',
                fontSize: 11,
                halign: 'center'
            },
            styles: {
                fontSize: this.options.fontSize.normal,
                textColor: [0, 0, 0],
                lineColor: [220, 220, 220],
                lineWidth: 0.3,
                cellPadding: { top: 3, bottom: 3, left: 5, right: 5 }
            },
            columnStyles: {
                0: { cellWidth: 'auto', halign: 'left',   valign: 'middle', fontStyle: 'bold' },
                1: { cellWidth: 30,     halign: 'center', valign: 'middle' },
                2: { cellWidth: 40,     halign: 'center', valign: 'middle' },
                3: { cellWidth: 40,     halign: 'right',  valign: 'middle' }
            }
        });

        const finalY = this.doc.previousAutoTable.finalY;
        return { subtotal, y: finalY };
    }

    // ─── totals block ─────────────────────────────────────────────────────────

    _drawTotals(subtotal, tableEndY) {
        const right = this.options.margins.right;
        const tva         = subtotal * this.options.tvaRate;
        const fiscalStamp = this.options.fiscalStamp;   // millimes
        const grandTotal  = subtotal + tva + fiscalStamp;

        let y = tableEndY + 12;
        const labelX  = 135;

        // Helper to draw one totals row
        const row = (label, valueMillimes, bold = false) => {
            this._setFont(this.options.fontSize.small, this.options.secondaryColor, bold ? 'bold' : 'normal');
            this.doc.text(label, labelX, y, { align: 'right' });
            this.doc.text(`${(valueMillimes / 1000).toFixed(3)} TND`, right, y, { align: 'right' });
            y += 7;
        };

        row('Sous-total:', subtotal);
        if (this.options.tvaRate > 0) {
            row(`TVA (${Math.round(this.options.tvaRate * 100)}%):`, tva);
        }
        if (fiscalStamp > 0) {
            row('Timbre Fiscal:', fiscalStamp);
        }

        // Separator line
        this.doc.setDrawColor(180, 180, 180);
        this.doc.line(labelX - 30, y - 3, right, y - 3);

        // Grand total row
        this._setFont(this.options.fontSize.normal, this.options.primaryColor, 'bold');
        this.doc.text('Total:', labelX, y + 2, { align: 'right' });
        this.doc.text(`${(grandTotal / 1000).toFixed(3)} TND`, right, y + 2, { align: 'right' });

        return { grandTotal, y: y + 2 };
    }

    // ─── footer ───────────────────────────────────────────────────────────────

    _drawFooter(y) {
        const { left } = this.options.margins;
        let fy = y + 20;

        this._setFont(this.options.fontSize.small, this.options.secondaryColor);

        if (this.options.rib) {
            this.doc.text('Les conditions de virement bancaire :', left, fy); fy += 5;
            this.doc.text(`RIB : ${this.options.rib}`, left, fy); fy += 5;
            if (this.options.ribOwner) {
                this.doc.text(`au nom de ${this.options.ribOwner}`, left, fy); fy += 5;
            }
            fy += 3;
        }

        if (this.options.phone || this.options.email || this.options.address) {
            this.doc.text('Contactez-nous :', left, fy); fy += 5;
            if (this.options.phone)   { this.doc.text(`Téléphone : ${this.options.phone}`, left, fy); fy += 5; }
            if (this.options.email)   { this.doc.text(`Email : ${this.options.email}`,     left, fy); fy += 5; }
            if (this.options.address) { this.doc.text(`Adresse : ${this.options.address}`, left, fy); fy += 5; }
        }
    }

    // ─── public API ──────────────────────────────────────────────────────────

    generateInvoice(customerData, items, invoiceDetails) {
        // Header (without total box — drawn after we know the grand total)
        this._drawHeader(invoiceDetails.number, invoiceDetails.date);

        // Customer
        this._drawCustomerDetails(customerData);

        // Table
        const { subtotal, y } = this._drawLineItems(items);

        // Totals section (right column)
        const { grandTotal, y: finalY } = this._drawTotals(subtotal, y);

        // Now draw the highlighted total box in the header area
        this._drawTotalBox(grandTotal);

        // Footer
        this._drawFooter(finalY);

        return this.doc;
    }
}
