window.ARDE_CONFIG = { whatsapp: "18096496048", desde: "2026-12-17", reservas: "whatsapp", llegada: "", hoja: "https://script.google.com/macros/s/AKfycbxLnIfRuUMbc7uptyRDAU6INu6JWr7bIa5jXy4HgMyFK3L0xCMp1_RJogNBwTNZoiKGrQ/exec", cerradas: ["2026-12-31"], ocupadas: {"2026-12-19": ["VIP A", "VIP B", "01", "02", "05", "06", "07", "08", "09", "10", "11", "13", "14", "15"]} };
// whatsapp: solo dígitos, con código de país. desde: primera noche (AAAA-MM-DD); antes de ese día no se ofrecen fechas.
// reservas: "whatsapp" (como siempre) o "toi" (el paso 3 registra la reserva en el punto de venta y luego ofrece WhatsApp).
// llegada: hora fija de llegada que se manda a TOi, "HH:MM" en 24 horas. Mientras esté vacía, "toi" no se enciende.
// ocupadas: mesas ya tomadas por noche, {"AAAA-MM-DD": ["02", "05"]}. Salen apagadas en el mapa y no se pueden elegir. Lo manda la hoja de reservas (estado confirmada o llegó); lo de aquí solo vale si la hoja no responde.
// cerradas: noches que no se ofrecen (evento privado), ["AAAA-MM-DD"].
// hoja: dirección del script de la hoja de reservas. Al tocar "reservar por WhatsApp" se le avisa la noche y la mesa. Vacía = no avisa.
window.ARDE_TABLES = [["01", 429.58, 313.47], ["02", 543.14, 314.7], ["03", 673.82, 314.74], ["04", 777.78, 313.92], ["05", 302.13, 316.54], ["06", 337.83, 443.74], ["07", 526.06, 453.34], ["08", 534.1, 671.52], ["09", 656.13, 741.27], ["10", 591.15, 449.44], ["11", 677.34, 451.14], ["12", 595.57, 536.21], ["13", 680.08, 536.99], ["14", 595.57, 601.15], ["15", 677.85, 600.97], ["16", 601.82, 681.09], ["17", 676.96, 698.8]];
