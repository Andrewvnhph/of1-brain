# Spec Delta

## Purpose

Cho phép khai báo và xem phần mềm (hệ thống ngoài) thuộc về một đối tác ngay trên form đối tác, bên cạnh mã của đối tác trong các hệ thống, mà vẫn giữ danh mục hệ thống ngoài tổng.

## ADDED Requirements

### Requirement: Search external systems by owner partner
The external-system search SHALL accept an optional owner partner id and then return only systems whose owner partner is that partner, still limited to systems visible from the current company. Without the parameter the result SHALL be unchanged.

#### Scenario: Filter by owner partner
- **GIVEN** systems ERP_A (owner partner A), ERP_B (owner partner B) and MISA (no owner) visible from the current company
- **WHEN** the user searches with owner partner id = A
- **THEN** only ERP_A is returned

#### Scenario: No owner filter
- **WHEN** the user searches without an owner partner id
- **THEN** ERP_A, ERP_B and MISA are all returned

### Requirement: Partner form shows the partner's own systems
The partner form SHALL have a tab "Hệ thống ngoài" with two sections: the systems owned by this partner, and the partner's codes in external systems.

#### Scenario: Tab layout
- **WHEN** the user opens a saved partner
- **THEN** the tab "Hệ thống ngoài" lists the systems owned by that partner and, below, the partner's external codes

#### Scenario: Unsaved partner
- **WHEN** the partner has not been saved yet
- **THEN** the systems section shows a hint to save the partner first and offers no add action, while the codes section still works

### Requirement: Add a system from the partner form
Adding a system from the partner form SHALL preset the owner to this partner and SHALL NOT let the user change the owner there.

#### Scenario: Add with preset owner
- **WHEN** the user adds a system from the partner's tab and saves it
- **THEN** the saved system has owner partner = this partner and appears in the partner's systems list and in the central external-systems catalog

### Requirement: Access of the partner systems section
The systems section SHALL follow the access of the external-system app, not the partner app: without view access it is hidden; without write access it is read-only. Systems inherited from a parent company SHALL open read-only.

#### Scenario: No view access on external systems
- **WHEN** a user who may edit partners but has no view access on external systems opens a partner
- **THEN** the systems section is not shown

#### Scenario: View-only access
- **WHEN** the user has view but not write access on external systems
- **THEN** the systems section lists the systems without add or archive actions
