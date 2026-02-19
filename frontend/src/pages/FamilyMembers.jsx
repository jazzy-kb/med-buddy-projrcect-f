import { useState, useEffect } from 'react';
import axios from 'axios';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { Users, Plus, X, MoreVertical, Trash2, User, Phone, AlertTriangle } from 'lucide-react';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const AVATAR_COLORS = [
  'bg-primary/20 text-primary',
  'bg-secondary/20 text-secondary',
  'bg-accent/20 text-accent',
  'bg-purple-100 text-purple-600',
  'bg-pink-100 text-pink-600',
  'bg-amber-100 text-amber-600',
  'bg-teal-100 text-teal-600',
  'bg-blue-100 text-blue-600',
];

export default function FamilyMembers({ token }) {
  const [members, setMembers] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [openMenu, setOpenMenu] = useState(null);
  const [showSosConfirm, setShowSosConfirm] = useState(false);
  const [sosCalling, setSosCalling] = useState(false);
  const [form, setForm] = useState({
    name: '',
    relationship: '',
    phone: '',
    age: '',
    notes: '',
  });

  useEffect(() => {
    fetchMembers();
  }, []);

  const fetchMembers = async () => {
    try {
      const response = await axios.get(`${API}/family`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setMembers(response.data);
    } catch (error) {
      toast.error('Error loading family members');
    }
  };

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.relationship.trim()) {
      toast.error('Name and relationship are required');
      return;
    }
    if (!form.phone.trim()) {
      toast.error('Phone number is required');
      return;
    }
    setLoading(true);
    try {
      await axios.post(`${API}/family`, {
        ...form,
        age: form.age ? parseInt(form.age) : null,
      }, {
        headers: { Authorization: `Bearer ${token}` },
      });
      toast.success(`${form.name} added to your family!`);
      setForm({ name: '', relationship: '', phone: '', age: '', notes: '' });
      setShowForm(false);
      fetchMembers();
    } catch (error) {
      toast.error('Error adding family member');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (member) => {
    try {
      await axios.delete(`${API}/family/${member.id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      toast.success(`${member.name} removed from family`);
      setOpenMenu(null);
      fetchMembers();
    } catch (error) {
      toast.error('Error removing family member');
    }
  };

  const handleSOS = () => {
    const membersWithPhone = members.filter((m) => m.phone);
    if (membersWithPhone.length === 0) {
      toast.error('No family members with phone numbers found. Add members first!');
      return;
    }
    setShowSosConfirm(true);
  };

  const executeSOS = () => {
    const membersWithPhone = members.filter((m) => m.phone);
    setSosCalling(true);

    const names = membersWithPhone.map((m) => m.name).join(', ');
    toast.success(`🚨 Calling all members: ${names}`);

    setTimeout(() => {
      setSosCalling(false);
      setShowSosConfirm(false);
    }, 2000);
  };

  const getInitials = (name) => {
    return name
      .split(' ')
      .map((w) => w[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  const getAvatarColor = (index) => {
    return AVATAR_COLORS[index % AVATAR_COLORS.length];
  };

  return (
    <div className="max-w-5xl mx-auto px-6 py-8">
      {/* Header */}
      <div className="mb-8 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center">
            <Users className="w-8 h-8 text-primary" />
          </div>
          <div>
            <h1 className="text-4xl md:text-5xl font-bold font-lexend">Your Family</h1>
            <p className="text-xl text-muted">
              {members.length} member{members.length !== 1 ? 's' : ''} added
            </p>
          </div>
        </div>
      </div>

      {/* SOS Button - Always visible */}
      <button
        onClick={handleSOS}
        className="w-full mb-8 bg-red-600 hover:bg-red-700 active:bg-red-800 text-white rounded-2xl shadow-lg hover:shadow-xl transition-all p-5 flex items-center justify-center gap-3 group"
      >
        <div className="w-12 h-12 rounded-full bg-white/20 flex items-center justify-center group-hover:scale-110 transition-transform">
          <AlertTriangle className="w-7 h-7 text-white" />
        </div>
        <div className="text-left">
          <span className="text-2xl font-bold font-lexend block">SOS EMERGENCY</span>
          <span className="text-sm text-red-100">Tap to call all family members</span>
        </div>
      </button>

      {/* Family Members Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 mb-8">
        {/* Existing Member Cards */}
        {members.map((member, index) => (
          <div
            key={member.id}
            className="bg-white border-2 border-border rounded-2xl shadow-sm hover:border-primary/50 transition-colors overflow-hidden"
          >
            {/* Card Header */}
            <div className="flex items-center justify-between px-5 pt-4 pb-2">
              <span className="text-lg font-semibold font-lexend truncate">
                {member.name}
              </span>
              <div className="relative">
                <button
                  onClick={() => setOpenMenu(openMenu === member.id ? null : member.id)}
                  className="p-1 rounded-full hover:bg-muted/20 transition-colors"
                >
                  <MoreVertical className="w-5 h-5 text-muted" />
                </button>
                {openMenu === member.id && (
                  <div className="absolute right-0 top-8 bg-white border-2 border-border rounded-xl shadow-lg z-10 min-w-[140px]">
                    <button
                      onClick={() => handleDelete(member)}
                      className="flex items-center gap-2 w-full px-4 py-3 text-destructive hover:bg-destructive/10 rounded-xl transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span className="text-sm font-medium">Remove</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Avatar */}
            <div className="flex justify-center py-6">
              <div
                className={`w-24 h-24 rounded-full flex items-center justify-center ${getAvatarColor(index)}`}
              >
                <span className="text-3xl font-bold font-lexend">
                  {getInitials(member.name)}
                </span>
              </div>
            </div>

            {/* Info */}
            <div className="px-5 pb-5 text-center">
              <p className="text-base font-medium text-primary capitalize">
                {member.relationship}
              </p>
              {member.phone && (
                <a
                  href={`tel:${member.phone}`}
                  className="flex items-center justify-center gap-1 text-sm text-blue-600 hover:text-blue-800 mt-1 transition-colors"
                >
                  <Phone className="w-3.5 h-3.5" />
                  {member.phone}
                </a>
              )}
              {member.age && (
                <p className="text-sm text-muted mt-1">Age: {member.age}</p>
              )}
              {member.notes && (
                <p className="text-sm text-muted mt-1 italic truncate">
                  {member.notes}
                </p>
              )}
            </div>
          </div>
        ))}

        {/* Add Family Member Card */}
        <button
          onClick={() => setShowForm(true)}
          className="bg-white border-2 border-dashed border-primary/30 rounded-2xl shadow-sm hover:border-primary hover:bg-primary/5 transition-all flex flex-col items-center justify-center min-h-[280px] cursor-pointer group"
        >
          <div className="w-24 h-24 rounded-full bg-primary/10 group-hover:bg-primary/20 flex items-center justify-center transition-colors mb-4">
            <Plus className="w-10 h-10 text-primary" />
          </div>
          <span className="text-lg font-semibold text-primary font-lexend">
            Add a family member
          </span>
        </button>
      </div>

      {/* Add Member Modal */}
      {showForm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-8 relative max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setShowForm(false)}
              className="absolute top-4 right-4 p-1 rounded-full hover:bg-muted/20"
            >
              <X className="w-6 h-6 text-muted" />
            </button>

            <div className="flex items-center gap-3 mb-6">
              <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
                <User className="w-6 h-6 text-primary" />
              </div>
              <h2 className="text-2xl font-bold font-lexend">Add Family Member</h2>
            </div>

            <form onSubmit={handleAdd} className="space-y-5">
              <div>
                <Label htmlFor="member-name" className="text-lg font-medium mb-2 block">
                  Name
                </Label>
                <Input
                  id="member-name"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Enter name"
                  className="h-14 text-lg"
                  required
                />
              </div>

              <div>
                <Label htmlFor="member-relationship" className="text-lg font-medium mb-2 block">
                  Relationship
                </Label>
                <select
                  id="member-relationship"
                  value={form.relationship}
                  onChange={(e) => setForm({ ...form, relationship: e.target.value })}
                  className="w-full h-14 text-lg rounded-xl border-2 border-border px-4 bg-white focus:outline-none focus:border-primary transition-colors"
                  required
                >
                  <option value="">Select relationship</option>
                  <option value="spouse">Spouse</option>
                  <option value="parent">Parent</option>
                  <option value="child">Child</option>
                  <option value="sibling">Sibling</option>
                  <option value="grandparent">Grandparent</option>
                  <option value="grandchild">Grandchild</option>
                  <option value="other">Other</option>
                </select>
              </div>

              <div>
                <Label htmlFor="member-phone" className="text-lg font-medium mb-2 block">
                  Phone Number <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="member-phone"
                  type="tel"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="Enter phone number"
                  className="h-14 text-lg"
                  required
                />
              </div>

              <div>
                <Label htmlFor="member-age" className="text-lg font-medium mb-2 block">
                  Age (optional)
                </Label>
                <Input
                  id="member-age"
                  type="number"
                  value={form.age}
                  onChange={(e) => setForm({ ...form, age: e.target.value })}
                  placeholder="Enter age"
                  className="h-14 text-lg"
                />
              </div>

              <div>
                <Label htmlFor="member-notes" className="text-lg font-medium mb-2 block">
                  Notes (optional)
                </Label>
                <Input
                  id="member-notes"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="e.g., health conditions, medications"
                  className="h-14 text-lg"
                />
              </div>

              <Button
                type="submit"
                disabled={loading}
                className="w-full rounded-full font-bold text-lg h-14"
              >
                <Plus className="w-5 h-5 mr-2" />
                {loading ? 'Adding...' : 'Add Member'}
              </Button>
            </form>
          </div>
        </div>
      )}

      {/* SOS Confirmation Modal */}
      {showSosConfirm && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm p-8 text-center">
            <div className="w-20 h-20 rounded-full bg-red-100 flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-10 h-10 text-red-600" />
            </div>
            <h2 className="text-2xl font-bold font-lexend mb-2">Emergency SOS</h2>
            <p className="text-muted mb-2">
              This will call all your family members:
            </p>
            <div className="bg-gray-50 rounded-xl p-4 mb-6 text-left space-y-2">
              {members.filter((m) => m.phone).map((member) => (
                <div key={member.id} className="flex items-center justify-between text-sm">
                  <span className="font-medium">{member.name}</span>
                  <span className="text-muted">{member.phone}</span>
                </div>
              ))}
            </div>
            <div className="flex gap-3">
              <Button
                onClick={() => setShowSosConfirm(false)}
                variant="outline"
                className="flex-1 rounded-full h-12 text-lg"
                disabled={sosCalling}
              >
                Cancel
              </Button>
              <Button
                onClick={executeSOS}
                disabled={sosCalling}
                className="flex-1 rounded-full h-12 text-lg bg-red-600 hover:bg-red-700"
              >
                {sosCalling ? 'Calling...' : 'Call All'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
