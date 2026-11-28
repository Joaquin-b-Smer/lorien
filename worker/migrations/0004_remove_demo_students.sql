-- Eliminar cuentas y registros de prueba del Portal de Alumnas
DELETE FROM class_attendances
WHERE LOWER(student_email) IN ('julieta.pereyra@gmail.com', 'lucia.f.ceramica@gmail.com');

DELETE FROM student_accounts
WHERE LOWER(email) IN ('julieta.pereyra@gmail.com', 'lucia.f.ceramica@gmail.com');

DELETE FROM enrollments
WHERE LOWER(email) IN ('julieta.pereyra@gmail.com', 'lucia.f.ceramica@gmail.com')
   OR UPPER(booking_code) IN ('LOR-2026-1042', 'LOR-2026-1125');
