import { useState, useCallback, useEffect } from "react"
import Loading from "../components/Loading"
import PayslipList from "../components/payslip/PayslipList"
import GeneratePayslipForm from "../components/payslip/GeneratePayslipForm"
import { useAuth } from "../../context/useAuth"
import api from "../api/axios"
import toast from "react-hot-toast"

const Payslips = () => {

  const [payslips, setPayslips] = useState([])
  const [employees, setEmployees] = useState([])
  const [loading, setLoading] = useState(true);
  const { user } = useAuth();

  const isAdmin = user?.role === "ADMIN" || user?.role_type === "ADMIN";

  const fetchPayslips = useCallback(async () => {
    try {
      const res = await api.get("/payslips");
      setPayslips(res.data.data || []);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : "Failed to load payslips";
      toast.error((error as { response?: { data?: { error?: string } } })?.response?.data?.error || msg);
    } finally {
      setLoading(false);
    }
  }, [])

  useEffect(() => {
    void Promise.resolve().then(() => fetchPayslips())
  }, [fetchPayslips])

  useEffect(() => {
    if (isAdmin) api.get("/employees").then((res) => setEmployees(res.data.filter((e: { isDeleted?: boolean }) => !e.isDeleted))).catch(() => { })
  }, [isAdmin])

  if (loading) return <Loading />

  return (
    <div className="animate-fade-in">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8">
        <div>
          <h1 className="page-title">Payslips</h1>
          <p className="page-subtitle">{isAdmin ? "Generate and manage employee payslips" : "Your payslip history"}</p>
        </div>
        {isAdmin && <GeneratePayslipForm employees={employees} onSuccess={fetchPayslips} />}
      </div>
      <PayslipList payslips={payslips} isAdmin={isAdmin} onDeleteSuccess={fetchPayslips} />
    </div>
  )
}

export default Payslips