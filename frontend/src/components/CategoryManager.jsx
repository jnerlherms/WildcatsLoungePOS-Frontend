import { useState } from "react";
import { posApi } from "../api/posApi";
import FilterSelect from "./FilterSelect";

const emptyForm = { name: "", description: "", categoryType: "DRINK" };

function CategoryFields({ data, onChange }) {
  return (
    <>
      <label className="field">
        <span>Category Name</span>
        <input
          className="input"
          placeholder="e.g. Beverages"
          value={data.name}
          onChange={(e) => onChange("name", e.target.value)}
          required
        />
      </label>
      <div className="field">
        <span>Category Type</span>
        <FilterSelect
          value={data.categoryType}
          ariaLabel="Category Type"
          onChange={(value) => onChange("categoryType", value)}
          options={[
            { value: "DRINK", label: "Drink" },
            { value: "PASTRY", label: "Pastry" },
          ]}
        />
      </div>
      <label className="field">
        <span>Description</span>
        <input
          className="input"
          placeholder="Optional description"
          value={data.description}
          onChange={(e) => onChange("description", e.target.value)}
        />
      </label>
    </>
  );
}

export default function CategoryManager({ categories, onRefresh }) {
  const [formData, setFormData] = useState(emptyForm);
  const [editData, setEditData] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [editError, setEditError] = useState("");

  const updateAddField = (key, value) =>
    setFormData((prev) => ({ ...prev, [key]: value }));

  const updateEditField = (key, value) =>
    setEditData((prev) => ({ ...prev, [key]: value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await posApi.createCategory(formData);
      closeAdd();
      await onRefresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editingId) return;
    setSaving(true);
    setEditError("");
    try {
      await posApi.updateCategory(editingId, editData);
      closeEdit();
      await onRefresh();
    } catch (err) {
      setEditError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const openAdd = () => {
    setEditingId(null);
    setFormData(emptyForm);
    setError("");
    setAdding(true);
  };

  const closeAdd = () => {
    setAdding(false);
    setFormData(emptyForm);
    setError("");
  };

  const startEdit = (cat) => {
    setAdding(false);
    setEditingId(cat.id);
    setEditData({
      name: cat.name,
      description: cat.description || "",
      categoryType: cat.categoryType || "DRINK",
    });
    setEditError("");
  };

  const closeEdit = () => {
    setEditingId(null);
    setEditData(emptyForm);
    setEditError("");
  };

  const handleDelete = async (id) => {
    setError("");
    try {
      await posApi.deleteCategory(id);
      if (editingId === id) closeEdit();
      await onRefresh();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="manage-layout">
      <section className="panel">
        <div className="section-heading">
          <h2>Categories ({categories.length})</h2>
          <button type="button" className="btn btn-primary" onClick={openAdd}>
            Add Category
          </button>
        </div>
        {error && !adding && <div className="alert error">{error}</div>}
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Name</th>
                <th>Type</th>
                <th>Description</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {categories.length === 0 ? (
                <tr>
                  <td colSpan="5" className="center muted">
                    No categories yet.
                  </td>
                </tr>
              ) : (
                categories.map((cat) => (
                  <tr key={cat.id}>
                    <td>{cat.id}</td>
                    <td>{cat.name}</td>
                    <td>
                      <span
                        className={`badge ${
                          cat.categoryType === "PASTRY" ? "warning" : "info"
                        }`}
                      >
                        {cat.categoryType || "DRINK"}
                      </span>
                    </td>
                    <td>{cat.description || "—"}</td>
                    <td className="actions-cell">
                      <div className="actions-cell-inner">
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => startEdit(cat)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => handleDelete(cat.id)}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {adding && (
        <div className="modal-backdrop" onClick={closeAdd}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Add Category</h3>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={closeAdd}
              >
                Close
              </button>
            </div>
            {error && <div className="alert error">{error}</div>}
            <form className="stack-form" onSubmit={handleSubmit}>
              <CategoryFields data={formData} onChange={updateAddField} />
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={closeAdd}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={saving}
                >
                  {saving ? "Saving..." : "Add Category"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editingId && (
        <div className="modal-backdrop" onClick={closeEdit}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Edit Category</h3>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={closeEdit}
              >
                Close
              </button>
            </div>
            {editError && <div className="alert error">{editError}</div>}
            <form className="stack-form" onSubmit={handleEditSubmit}>
              <CategoryFields data={editData} onChange={updateEditField} />
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={closeEdit}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? "Saving..." : "Update Category"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
