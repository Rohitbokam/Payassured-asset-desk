BEGIN;
SET LOCAL TIME ZONE 'Asia/Kolkata';
INSERT INTO employees(employee_id,employee_name,email,department,employment_status) VALUES
('E101','Asha Menon','asha@example.test','Engineering','Active'),
('E102','Ravi Rao','ravi@example.test','Operations','Active'),
('E103','Neha Shah','neha@example.test','Finance','Active'),
('E104','Imran Khan','imran@example.test','Support','Inactive'),
('E105','Meera Iyer','meera@example.test','Engineering','Active')
ON CONFLICT DO NOTHING;
INSERT INTO assets(asset_code,asset_name,asset_category,brand,model,serial_number,purchase_date,purchase_price,warranty_expiry_date,asset_status,assigned_employee_id,notes)
SELECT code,name,category,brand,model,serial,current_date-age,price,current_date+expiry,status,e.id,notes
FROM (VALUES
('IT-101','Engineering laptop','Laptop','Lenovo','ThinkPad E14','DEMO-101',350,63000,15,'Assigned','E101','USB-C charger included.'),
('IT-102','Spare laptop','Laptop','Dell','Latitude 3440','DEMO-102',60,56000,305,'Available',NULL,'Kept in the IT cabinet.'),
('IT-103','Design monitor','Monitor','LG','27QN600','DEMO-103',340,18500,25,'Assigned','E105',''),
('IT-104','Support desktop','Desktop','HP','ProDesk 400','DEMO-104',550,41000,20,'Under Maintenance',NULL,'Waiting for a power supply.'),
('IT-105','Test phone','Mobile Phone','Samsung','Galaxy A35','DEMO-105',90,24500,275,'Assigned','E102',''),
('IT-106','Meeting room switch','Networking Equipment','TP-Link','TL-SG108','DEMO-106',120,4800,245,'Available',NULL,''),
('IT-107','USB-C dock','Accessories','Anker','565','DEMO-107',70,7200,295,'Available',NULL,''),
('IT-108','Legacy desktop','Desktop','Dell','OptiPlex 7040','DEMO-108',1300,35000,-40,'Retired',NULL,'Awaiting recycling.'),
('IT-109','Finance monitor','Monitor','BenQ','GW2480','DEMO-109',145,11200,220,'Assigned','E103',''),
('IT-110','Backup drive','Other','Seagate','Expansion 2 TB','DEMO-110',50,6500,315,'Available',NULL,'')
) AS v(code,name,category,brand,model,serial,age,price,expiry,status,employee,notes)
LEFT JOIN employees e ON e.employee_id=v.employee
ON CONFLICT (asset_code) DO NOTHING;
INSERT INTO subscriptions(subscription_name,service_provider,subscription_category,subscription_cost,billing_cycle,subscription_start_date,next_renewal_date,total_licenses,used_licenses,subscription_status,auto_renewal,notes)
SELECT v.name,provider,category,cost,cycle,current_date-age,current_date+renewal,total,used,status,auto,notes
FROM (VALUES
('Google Workspace','Google','Productivity Software',10000,'Monthly',180,7,20,12,'Active',true,'Company email and documents.'),
('GitHub Team','GitHub','Developer Tools',24000,'Yearly',350,15,15,6,'Active',true,'Review unused seats before renewal.'),
('Cloud Hosting','ExampleCloud','Cloud Infrastructure',30000,'Quarterly',180,21,5,5,'Active',false,''),
('AI credits','Example AI','Artificial Intelligence',3600,'Monthly',90,18,10,3,'Active',false,''),
('Endpoint protection','ExampleShield','Security',12000,'Half-Yearly',145,35,24,21,'Active',true,''),
('Company domain','Example Domains','Domain and Hosting',1500,'Yearly',290,75,1,1,'Active',true,''),
('Legacy chat','Example Chat','Communication',4500,'Monthly',190,-10,20,0,'Expired',false,''),
('Design trial','Example Design','Other',2100,'Monthly',80,5,5,1,'Cancelled',false,'')
) AS v(name,provider,category,cost,cycle,age,renewal,total,used,status,auto,notes)
WHERE NOT EXISTS (SELECT 1 FROM subscriptions s WHERE s.subscription_name=v.name AND s.service_provider=v.provider);
COMMIT;
